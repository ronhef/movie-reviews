import request from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createMovie, createUser } from '../helpers/factories';

useTestDb();
const app = createApp();

async function review(movieId: string, token: string, body: Record<string, unknown>) {
  return request(app).post(`/api/movies/${movieId}/reviews`).set(auth(token)).send(body);
}

describe('Reviews API', () => {
  it('full flow: reviews update the movie rating; deleting the movie removes its reviews', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const movie = await createMovie(app, alice.token);

    expect((await review(movie.id, alice.token, { rating: 8, text: 'Great' })).status).toBe(201);
    const bobs = await review(movie.id, bob.token, { rating: 6 });
    expect(bobs.status).toBe(201);
    expect(bobs.body.data).toMatchObject({
      movie: movie.id,
      user: { id: bob.user.id, username: bob.user.username },
      rating: 6,
    });

    let details = await request(app).get(`/api/movies/${movie.id}`);
    expect(details.body.data).toMatchObject({ avgRating: 7, reviewsCount: 2 });

    // Bob edits his review -> average changes
    await request(app)
      .patch(`/api/reviews/${bobs.body.data.id}`)
      .set(auth(bob.token))
      .send({ rating: 10 });
    details = await request(app).get(`/api/movies/${movie.id}`);
    expect(details.body.data.avgRating).toBe(9);

    // Bob deletes his review -> count drops
    expect(
      (await request(app).delete(`/api/reviews/${bobs.body.data.id}`).set(auth(bob.token))).status,
    ).toBe(204);
    details = await request(app).get(`/api/movies/${movie.id}`);
    expect(details.body.data).toMatchObject({ avgRating: 8, reviewsCount: 1 });

    // Deleting the movie removes its reviews
    await request(app).delete(`/api/movies/${movie.id}`).set(auth(alice.token));
    const all = await request(app).get(`/api/reviews?movie=${movie.id}`);
    expect(all.body.meta.total).toBe(0);
  });

  it('lists the reviews of one movie only', async () => {
    const { token } = await createUser();
    const m1 = await createMovie(app, token, { title: 'One' });
    const m2 = await createMovie(app, token, { title: 'Two' });
    await review(m1.id, token, { rating: 5 });
    await review(m2.id, token, { rating: 9 });

    const res = await request(app).get(`/api/movies/${m1.id}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].rating).toBe(5);
  });

  it('allows one review per user per movie (409)', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    await review(movie.id, token, { rating: 5 });
    const second = await review(movie.id, token, { rating: 6 });
    expect(second.status).toBe(409);
    expect(second.body.error.message).toBe('You have already reviewed this movie');
  });

  it('gives the same clear 409 when one user sends two reviews at once', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    const results = await Promise.all(
      [5, 6, 7].map((rating) => review(movie.id, token, { rating })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(res.body.error.message).toBe('You have already reviewed this movie');
    }
    const { body } = await request(app).get(`/api/movies/${movie.id}`);
    expect(body.data.reviewsCount).toBe(1);
  });

  it('keeps the rating right when many users review at the same moment', async () => {
    const users = await Promise.all(Array.from({ length: 20 }, () => createUser()));
    const movie = await createMovie(app, users[0].token);
    const results = await Promise.all(
      users.map(({ token }, i) => review(movie.id, token, { rating: i < 10 ? 4 : 9 })),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    const { body } = await request(app).get(`/api/movies/${movie.id}`);
    expect(body.data).toMatchObject({ avgRating: 6.5, reviewsCount: 20 });
  });

  it('shows who wrote a review everywhere, and nothing private about them', async () => {
    const { user, token } = await createUser();
    const movie = await createMovie(app, token);
    const created = await review(movie.id, token, { rating: 7 });
    const url = `/api/reviews/${created.body.data.id}`;
    const author = { id: user.id, username: user.username };

    expect(created.body.data.user).toEqual(author);
    expect((await request(app).get(url)).body.data.user).toEqual(author);
    const updated = await request(app).patch(url).set(auth(token)).send({ rating: 8 });
    expect(updated.body.data.user).toEqual(author);
    for (const list of [`/api/movies/${movie.id}/reviews`, `/api/reviews?user=${user.id}`]) {
      const { body } = await request(app).get(list);
      expect(body.data).toHaveLength(1);
      expect(body.data[0].user).toEqual(author);
    }
  });

  it('filters reviews by a range of ratings', async () => {
    const users = await Promise.all([createUser(), createUser(), createUser()]);
    const movie = await createMovie(app, users[0].token);
    for (const [i, rating] of [3, 6, 9].entries()) {
      await review(movie.id, users[i].token, { rating });
    }
    const res = await request(app).get(`/api/movies/${movie.id}/reviews?minRating=5&sort=-rating`);
    expect(res.body.data.map((r: { rating: number }) => r.rating)).toEqual([9, 6]);
  });

  it('validates the rating', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    for (const rating of [0, 11, 4.5, 'ten']) {
      expect((await review(movie.id, token, { rating })).status).toBe(400);
    }
  });

  it('returns 404 when reviewing a movie that does not exist', async () => {
    const { token } = await createUser();
    expect((await review(new Types.ObjectId().toString(), token, { rating: 5 })).status).toBe(404);
  });

  it('lets only the writer edit a review, while an admin can still delete it', async () => {
    const author = await createUser();
    const other = await createUser();
    const admin = await createUser('admin');
    const movie = await createMovie(app, author.token);
    const { body } = await review(movie.id, author.token, { rating: 7, text: 'Mine' });
    const url = `/api/reviews/${body.data.id}`;
    const edit = (path: string, token: string) =>
      request(app).patch(path).set(auth(token)).send({ rating: 1, text: 'Changed' });

    expect((await edit(url, other.token)).status).toBe(403);
    expect((await edit(url, admin.token)).status).toBe(403);
    expect((await request(app).get(url)).body.data).toMatchObject({ rating: 7, text: 'Mine' });

    const own = await review(movie.id, admin.token, { rating: 5 });
    expect((await edit(`/api/reviews/${own.body.data.id}`, admin.token)).status).toBe(200);
    expect((await request(app).delete(url).set(auth(admin.token))).status).toBe(204);
  });

  it('rejects an empty update', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    const { body } = await review(movie.id, token, { rating: 7 });
    const res = await request(app).patch(`/api/reviews/${body.data.id}`).set(auth(token)).send({});
    expect(res.status).toBe(400);
  });

  it('refuses a review of a movie that is not out yet, but accepts one from this year', async () => {
    const { token } = await createUser();
    const year = new Date().getFullYear();
    const upcoming = await createMovie(app, token, { releaseYear: year + 1 });
    const current = await createMovie(app, token, { releaseYear: year });

    const refused = await review(upcoming.id, token, { rating: 9 });
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toBe('This movie has not been released yet');
    const movie = await request(app).get(`/api/movies/${upcoming.id}`);
    expect(movie.body.data).toMatchObject({ avgRating: 0, reviewsCount: 0 });

    expect((await review(current.id, token, { rating: 9 })).status).toBe(201);
  });
});
