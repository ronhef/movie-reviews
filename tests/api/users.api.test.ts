import request from 'supertest';
import { createApp } from '../../src/app';
import { ReviewModel } from '../../src/modules/reviews/review.model';
import { UserModel } from '../../src/modules/users/user.model';
import { useTestDb } from '../setup/db';
import { auth, createMovie, createUser, movieInput } from '../helpers/factories';

useTestDb();
const app = createApp();

const patchUser = (id: string, token: string, body: object) =>
  request(app).patch(`/api/users/${id}`).set(auth(token)).send(body);
const deleteSelf = (token: string) => request(app).delete('/api/auth/me').set(auth(token));
const deleteUser = (id: string, token: string) =>
  request(app).delete(`/api/users/${id}`).set(auth(token));
const review = (movieId: string, token: string, rating: number) =>
  request(app).post(`/api/movies/${movieId}/reviews`).set(auth(token)).send({ rating });
const getMovie = async (id: string) => (await request(app).get(`/api/movies/${id}`)).body.data;

// Who may call these routes is covered by permissions.api.test.ts
describe('Users API', () => {
  it('filters by role and never returns the password hash', async () => {
    const admin = await createUser('admin');
    const { user } = await createUser();
    const res = await request(app).get('/api/users?role=user').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((u: { id: string }) => u.id)).toEqual([user.id]);
    expect(res.body.data[0].passwordHash).toBeUndefined();
  });

  it('searches by username or email', async () => {
    const admin = await createUser('admin');
    const people = [
      { username: 'Dana', email: 'first@example.com' },
      { username: 'someone', email: 'dana2@example.com' },
      { username: 'other', email: 'other@example.com' },
    ];
    await UserModel.create(people.map((p) => ({ ...p, passwordHash: 'x' })));
    const res = await request(app)
      .get('/api/users?search=dana&sort=username')
      .set(auth(admin.token));
    expect(res.body.data.map((u: { email: string }) => u.email).sort()).toEqual([
      'dana2@example.com',
      'first@example.com',
    ]);
  });

  it('does not expose POST /api/users', async () => {
    const admin = await createUser('admin');
    const res = await request(app)
      .post('/api/users')
      .set(auth(admin.token))
      .send({ username: 'new', email: 'new@example.com', password: 'secret123' });
    expect(res.status).toBe(404);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('a promoted user gets admin rights at the next login', async () => {
    const admin = await createUser('admin');
    const credentials = { email: 'promoted@example.com', password: 'secret123' };
    const registered = await request(app)
      .post('/api/auth/register')
      .send({ username: 'promoted', ...credentials });
    const { user, token: oldToken } = registered.body.data;

    const res = await patchUser(user.id, admin.token, { role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('admin');

    expect((await request(app).get('/api/users').set(auth(oldToken))).status).toBe(403);
    const login = await request(app).post('/api/auth/login').send(credentials);
    const newToken = login.body.data.token;
    expect((await request(app).get('/api/users').set(auth(newToken))).status).toBe(200);
  });

  it('rejects an unknown role', async () => {
    const admin = await createUser('admin');
    const { user } = await createUser();
    expect((await patchUser(user.id, admin.token, { role: 'root' })).status).toBe(400);
  });
});

describe('Keeping an admin in the system', () => {
  it('an admin cannot remove their own role or delete themselves', async () => {
    const { user, token } = await createUser('admin');
    // An id is hex, so upper case names the same user
    for (const id of [user.id, user.id.toUpperCase()]) {
      expect((await patchUser(id, token, { role: 'user' })).status).toBe(403);
      expect((await deleteUser(id, token)).status).toBe(403);
    }
    expect((await UserModel.findById(user.id))?.role).toBe('admin');
  });

  it('an admin can still rename themselves', async () => {
    const { user, token } = await createUser('admin');
    const res = await patchUser(user.id, token, { username: 'boss', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ username: 'boss', role: 'admin' });
  });

  it('a demoted or deleted admin cannot use the old token against other admins', async () => {
    const last = await createUser('admin');
    const demoted = await createUser('admin');
    const deleted = await createUser('admin');
    expect((await patchUser(demoted.user.id, last.token, { role: 'user' })).status).toBe(200);
    expect((await deleteUser(deleted.user.id, last.token)).status).toBe(204);

    for (const { token } of [demoted, deleted]) {
      expect((await patchUser(last.user.id, token, { role: 'user' })).status).toBe(403);
      expect((await deleteUser(last.user.id, token)).status).toBe(403);
    }
    expect((await UserModel.findById(last.user.id))?.role).toBe('admin');
  });
});

describe('Deleting a user', () => {
  it.each(['an admin', 'the user'])(
    'by %s: reviews go, ratings update, movies stay',
    async (by) => {
      const admin = await createUser('admin');
      const leaving = await createUser();
      const staying = await createUser();
      const shared = await createMovie(app, leaving.token, { title: 'Shared' });
      const onlyTheirs = await createMovie(app, staying.token, { title: 'Only theirs' });
      await review(shared.id, leaving.token, 2);
      await review(shared.id, staying.token, 8);
      await review(onlyTheirs.id, leaving.token, 5);
      expect(await getMovie(shared.id)).toMatchObject({ avgRating: 5, reviewsCount: 2 });

      const res =
        by === 'an admin'
          ? await deleteUser(leaving.user.id, admin.token)
          : await deleteSelf(leaving.token);
      expect(res.status).toBe(204);

      expect(await UserModel.findById(leaving.user.id)).toBeNull();
      expect(await ReviewModel.countDocuments({ user: leaving.user.id })).toBe(0);
      expect(await ReviewModel.countDocuments({ user: staying.user.id })).toBe(1);
      expect(await getMovie(shared.id)).toMatchObject({
        createdBy: leaving.user.id,
        avgRating: 8,
        reviewsCount: 1,
      });
      expect(await getMovie(onlyTheirs.id)).toMatchObject({ avgRating: 0, reviewsCount: 0 });
    },
  );

  it('stops their token from adding movies or reviews', async () => {
    const admin = await createUser('admin');
    const deleted = await createUser();
    const movie = await createMovie(app, admin.token);
    expect((await deleteUser(deleted.user.id, admin.token)).status).toBe(204);

    const newReview = await review(movie.id, deleted.token, 1);
    const newMovie = await request(app)
      .post('/api/movies')
      .set(auth(deleted.token))
      .send(movieInput());
    for (const res of [newReview, newMovie]) {
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('User no longer exists');
    }
    expect(await ReviewModel.countDocuments()).toBe(0);
    expect((await request(app).get('/api/movies')).body.meta.total).toBe(1);
  });
});

describe('DELETE /api/auth/me', () => {
  it('deletes only the caller, whatever id is sent', async () => {
    const leaving = await createUser();
    const other = await createUser();
    const res = await request(app)
      .delete(`/api/auth/me?id=${other.user.id}`)
      .set(auth(leaving.token))
      .send({ id: other.user.id });
    expect(res.status).toBe(204);
    expect(await UserModel.findById(leaving.user.id)).toBeNull();
    expect(await UserModel.findById(other.user.id)).not.toBeNull();
  });

  it('returns 401 when the account is already deleted', async () => {
    const { token } = await createUser();
    expect((await deleteSelf(token)).status).toBe(204);
    expect((await deleteSelf(token)).status).toBe(401);
  });

  it('goes by the current role, not the one in the token', async () => {
    const promoted = await createUser();
    const demoted = await createUser('admin');
    await promoted.user.updateOne({ role: 'admin' });
    await demoted.user.updateOne({ role: 'user' });
    expect((await deleteSelf(promoted.token)).status).toBe(403);
    expect(await UserModel.findById(promoted.user.id)).not.toBeNull();
    expect((await deleteSelf(demoted.token)).status).toBe(204);
  });
});
