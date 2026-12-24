import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('App', () => {
  it('serves /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows cross-origin requests', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://example.com');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.error.message).toMatch(/not found/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('returns 413 for a body over 100kb', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.c', password: 'x'.repeat(200 * 1024) }));
    expect(res.status).toBe(413);
  });

  it('documents every resource in the OpenAPI spec', async () => {
    const { body } = await request(app).get('/api-docs.json');
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining([
        '/auth/register',
        '/movies',
        '/movies/{id}',
        '/movies/{movieId}/reviews',
        '/reviews/{id}',
        '/users',
      ]),
    );
  });
});

describe('List parameters in the OpenAPI spec', () => {
  it('documents paging, search, sort, filters and ranges', async () => {
    const { body } = await request(app).get('/api-docs.json');
    const names = body.paths['/movies'].get.parameters.map((p: { name: string }) => p.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'page',
        'limit',
        'search',
        'sort',
        'genres',
        'releaseYear',
        'minReleaseYear',
        'maxReleaseYear',
      ]),
    );
  });
});

describe('Auth rate limit', () => {
  // Bad input is rejected with 400 before the database is touched, so no DB is needed.
  const login = (app: ReturnType<typeof createApp>) =>
    request(app).post('/api/auth/login').send({});

  it('returns 429 once the limit is exceeded', async () => {
    const limited = createApp({ authRateLimit: { windowMs: 60_000, max: 2 } });
    expect((await login(limited)).status).toBe(400);
    expect((await login(limited)).status).toBe(400);

    const res = await login(limited);
    expect(res.status).toBe(429);
    expect(res.body.error.message).toMatch(/too many requests/i);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('counts login and register together, and leaves other routes alone', async () => {
    const limited = createApp({ authRateLimit: { windowMs: 60_000, max: 1 } });
    await login(limited);
    expect((await request(limited).post('/api/auth/register').send({})).status).toBe(429);
    expect((await request(limited).get('/health')).status).toBe(200);
  });
});
