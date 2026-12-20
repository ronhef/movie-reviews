import request from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createMovie, createUser, movieInput } from '../helpers/factories';

useTestDb();
const app = createApp();

describe('Movies API', () => {
  describe('POST /api/movies', () => {
    it('requires authentication', async () => {
      expect((await request(app).post('/api/movies').send(movieInput())).status).toBe(401);
    });

    it('creates a movie owned by the caller, ignoring server-controlled fields', async () => {
      const { user, token } = await createUser();
      const res = await request(app)
        .post('/api/movies')
        .set(auth(token))
        .send(movieInput({ avgRating: 10, reviewsCount: 99, createdBy: new Types.ObjectId() }));
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        title: 'The Matrix',
        createdBy: user.id,
        avgRating: 0,
        reviewsCount: 0,
      });
    });

    it.each([
      ['missing title', { title: undefined }],
      ['year before cinema', { releaseYear: 1700 }],
      ['year as text', { releaseYear: 'nineteen' }],
    ])('rejects %s with 400', async (_name, overrides) => {
      const { token } = await createUser();
      const res = await request(app)
        .post('/api/movies')
        .set(auth(token))
        .send(movieInput(overrides));
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/movies/:id', () => {
    it('returns the movie with rating fields', async () => {
      const { token } = await createUser();
      const movie = await createMovie(app, token);
      const res = await request(app).get(`/api/movies/${movie.id}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: movie.id, reviewsCount: 0, avgRating: 0 });
    });

    it('returns 400 for a malformed id and 404 for an unknown one', async () => {
      expect((await request(app).get('/api/movies/abc')).status).toBe(400);
      expect((await request(app).get(`/api/movies/${new Types.ObjectId()}`)).status).toBe(404);
    });
  });

  describe('PATCH and DELETE permissions', () => {
    it('lets the owner and an admin modify, but not another user', async () => {
      const owner = await createUser();
      const other = await createUser();
      const admin = await createUser('admin');
      const movie = await createMovie(app, owner.token);
      const url = `/api/movies/${movie.id}`;

      expect(
        (await request(app).patch(url).set(auth(other.token)).send({ title: 'Hacked' })).status,
      ).toBe(403);
      expect((await request(app).delete(url).set(auth(other.token))).status).toBe(403);

      const ownerEdit = await request(app)
        .patch(url)
        .set(auth(owner.token))
        .send({ title: 'The Matrix (1999)' });
      expect(ownerEdit.status).toBe(200);
      expect(ownerEdit.body.data.title).toBe('The Matrix (1999)');

      expect((await request(app).delete(url).set(auth(admin.token))).status).toBe(204);
      expect((await request(app).get(url)).status).toBe(404);
    });

    it('rejects an empty PATCH body', async () => {
      const { token } = await createUser();
      const movie = await createMovie(app, token);
      expect(
        (await request(app).patch(`/api/movies/${movie.id}`).set(auth(token)).send({})).status,
      ).toBe(400);
    });
  });

  describe('GET /api/movies (search, filter, sort, paginate)', () => {
    beforeEach(async () => {
      const { token } = await createUser();
      await createMovie(app, token, { title: 'The Matrix', releaseYear: 1999, genres: ['Sci-Fi'] });
      await createMovie(app, token, {
        title: 'Inception',
        releaseYear: 2010,
        genres: ['Sci-Fi'],
        director: 'Christopher Nolan',
      });
      await createMovie(app, token, {
        title: 'Amélie',
        releaseYear: 2001,
        genres: ['Comedy'],
        director: 'Jean-Pierre Jeunet',
      });
    });

    const titles = (res: request.Response) => res.body.data.map((m: { title: string }) => m.title);

    it('searches by text', async () => {
      expect(titles(await request(app).get('/api/movies?search=nolan'))).toEqual(['Inception']);
    });

    it('filters by genre (case-insensitive) and year', async () => {
      const res = await request(app).get('/api/movies?genres=sci-fi&sort=releaseYear');
      expect(titles(res)).toEqual(['The Matrix', 'Inception']);
      expect(titles(await request(app).get('/api/movies?releaseYear=2001'))).toEqual(['Amélie']);
    });

    it('paginates with meta', async () => {
      const res = await request(app).get('/api/movies?sort=title&limit=2&page=2');
      expect(titles(res)).toEqual(['The Matrix']);
      expect(res.body.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });
    });

    it('rejects an unknown sort field', async () => {
      expect((await request(app).get('/api/movies?sort=password')).status).toBe(400);
    });
  });
});
