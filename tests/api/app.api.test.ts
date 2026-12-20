import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('App', () => {
  it('serves /health', async () => {
    expect((await request(app).get('/health')).body).toEqual({ status: 'ok' });
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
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
