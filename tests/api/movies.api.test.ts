import request from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../src/app';
import { MovieModel } from '../../src/modules/movies/movie.model';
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
        .send(
          movieInput({
            title: 'The Matrix',
            avgRating: 10,
            reviewsCount: 99,
            createdBy: new Types.ObjectId(),
          }),
        );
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

  it('accepts a description of 20000 characters, and no more', async () => {
    const { token } = await createUser();
    const post = (length: number) =>
      request(app)
        .post('/api/movies')
        .set(auth(token))
        .send(movieInput({ description: 'x'.repeat(length) }));
    expect((await post(20000)).status).toBe(201);
    expect((await post(20001)).status).toBe(400);
  });

  it('accepts a release year up to five years ahead, and no further', async () => {
    const { token } = await createUser();
    const post = (releaseYear: number) =>
      request(app).post('/api/movies').set(auth(token)).send(movieInput({ releaseYear }));
    const limit = new Date().getFullYear() + 5;
    expect((await post(limit)).status).toBe(201);
    expect((await post(limit + 1)).status).toBe(400);
  });

  describe('duplicates (same title and year)', () => {
    const post = (token: string, overrides: object) =>
      request(app)
        .post('/api/movies')
        .set(auth(token))
        .send({ ...movieInput(), ...overrides });

    it('rejects a second copy with 409, even from another user and in another case', async () => {
      const first = await createUser();
      const second = await createUser();
      expect((await post(first.token, { title: 'Dune', releaseYear: 2021 })).status).toBe(201);

      const res = await post(second.token, { title: ' dune ', releaseYear: 2021 });
      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe(
        'A movie with this title and release year already exists',
      );
      expect((await post(second.token, { title: 'Dune', releaseYear: 1984 })).status).toBe(201);
    });

    it('adds the movie only once when two requests arrive together', async () => {
      const { token } = await createUser();
      const results = await Promise.all([
        post(token, { title: 'Dune', releaseYear: 2021 }),
        post(token, { title: 'Dune', releaseYear: 2021 }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('rejects an update that would create a duplicate, but not saving the same title', async () => {
      const { token } = await createUser();
      await createMovie(app, token, { title: 'Dune', releaseYear: 2021 });
      const other = await createMovie(app, token, { title: 'Dune', releaseYear: 1984 });
      const patch = (body: object) =>
        request(app).patch(`/api/movies/${other.id}`).set(auth(token)).send(body);

      expect((await patch({ releaseYear: 2021 })).status).toBe(409);
      expect((await patch({ title: 'DUNE' })).status).toBe(200);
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

    it('searches by the name of an actor', async () => {
      const { token } = await createUser();
      await createMovie(app, token, { title: 'Alien', actors: ['Sigourney Weaver'] });
      expect(titles(await request(app).get('/api/movies?search=weaver'))).toEqual(['Alien']);
    });

    it('lists the newest first by default, and at most 100 per page', async () => {
      await MovieModel.deleteMany({});
      const { user } = await createUser();
      const added = (title: string, createdAt: string) => ({
        ...movieInput({ title }),
        createdBy: user.id,
        createdAt: new Date(createdAt),
      });
      await MovieModel.create([
        added('Middle', '2026-01-02'),
        added('Newest', '2026-01-03'),
        added('Oldest', '2026-01-01'),
      ]);
      const res = await request(app).get('/api/movies?limit=500');
      expect(titles(res)).toEqual(['Newest', 'Middle', 'Oldest']);
      expect(res.body.meta.limit).toBe(100);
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

    it('returns an empty page, with the real total, past the last one', async () => {
      const res = await request(app).get('/api/movies?limit=2&page=9');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [], meta: { total: 3, page: 9, limit: 2, totalPages: 2 } });
    });

    it('rejects an absurd page number instead of failing', async () => {
      expect((await request(app).get('/api/movies?page=1e300')).status).toBe(400);
      expect((await request(app).get(`/api/movies?page=${Number.MAX_SAFE_INTEGER}`)).status).toBe(
        200,
      );
    });

    it('shows every movie exactly once across pages when the sort values are equal', async () => {
      const { user } = await createUser();
      await MovieModel.insertMany(
        Array.from({ length: 40 }, (_, i) => ({
          ...movieInput({ title: `Movie ${i}` }),
          createdBy: user.id,
        })),
      );
      const ids: string[] = [];
      for (let page = 1; page <= 9; page++) {
        const res = await request(app).get(`/api/movies?sort=-avgRating&limit=5&page=${page}`);
        ids.push(...res.body.data.map((m: { id: string }) => m.id));
      }
      expect(ids).toHaveLength(43);
      expect(new Set(ids).size).toBe(43);
    });

    it('filters by a range of years', async () => {
      const get = async (query: string) =>
        titles(await request(app).get(`/api/movies?sort=releaseYear&${query}`));
      expect(await get('minReleaseYear=1999&maxReleaseYear=2001')).toEqual([
        'The Matrix',
        'Amélie',
      ]);
      expect(await get('minReleaseYear=2002')).toEqual(['Inception']);
      expect((await request(app).get('/api/movies?minReleaseYear=abc')).status).toBe(400);
    });

    it('combines search, filter and range', async () => {
      const res = await request(app).get(
        '/api/movies?search=the&genres=sci-fi&maxReleaseYear=2000',
      );
      expect(titles(res)).toEqual(['The Matrix']);
    });

    it('does not let the query string inject MongoDB operators', async () => {
      for (const query of ['releaseYear[$gt]=2005', '$where=false', 'title[$ne]=x']) {
        const res = await request(app).get(`/api/movies?${query}`);
        expect(res.status).toBe(200);
        expect(res.body.meta.total).toBe(3); // ignored, so nothing is filtered out
      }
    });

    it('rejects an unknown sort field', async () => {
      expect((await request(app).get('/api/movies?sort=password')).status).toBe(400);
    });
  });
});
