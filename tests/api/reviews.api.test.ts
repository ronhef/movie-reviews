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
    expect(bobs.body.data).toMatchObject({ movie: movie.id, user: bob.user.id, rating: 6 });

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
    expect((await review(movie.id, token, { rating: 6 })).status).toBe(409);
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

  it("forbids editing someone else's review, but lets an admin delete it", async () => {
    const author = await createUser();
    const other = await createUser();
    const admin = await createUser('admin');
    const movie = await createMovie(app, author.token);
    const { body } = await review(movie.id, author.token, { rating: 7 });
    const url = `/api/reviews/${body.data.id}`;

    expect((await request(app).patch(url).set(auth(other.token)).send({ rating: 1 })).status).toBe(
      403,
    );
    expect((await request(app).delete(url).set(auth(admin.token))).status).toBe(204);
  });
});
