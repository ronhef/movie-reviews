import request from 'supertest';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createUser } from '../helpers/factories';

useTestDb();
const app = createApp();

const MISSING_ID = '507f1f77bcf86cd799439011';

describe('Ids in the path, on every resource', () => {
  const routes = [
    ['get', '/api/movies/:id'],
    ['patch', '/api/movies/:id'],
    ['delete', '/api/movies/:id'],
    ['get', '/api/movies/:id/reviews'],
    ['post', '/api/movies/:id/reviews'],
    ['get', '/api/reviews/:id'],
    ['patch', '/api/reviews/:id'],
    ['delete', '/api/reviews/:id'],
    ['get', '/api/users/:id'],
    ['patch', '/api/users/:id'],
    ['delete', '/api/users/:id'],
  ] as const;
  // Valid for all of them (unknown fields are dropped), so only the id can be at fault.
  const body = { title: 'New title', rating: 5, username: 'newname' };

  it.each(routes)('%s %s: 400 for an invalid id, 404 for a missing one', async (method, path) => {
    const { token } = await createUser('admin');
    const call = (id: string) =>
      request(app)[method](path.replace(':id', id)).set(auth(token)).send(body);

    const invalid = await call('not-an-id');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.message).toMatch(/^Invalid /);

    const missing = await call(MISSING_ID);
    expect(missing.status).toBe(404);
    expect(missing.body.error.message).toMatch(/not found$/);
  });
});

describe('Malformed requests never cause a 500', () => {
  it.each([
    ['broken URL encoding', '/api/movies/%E0%A4%A'],
    ['a null byte in search', '/api/movies?search=%00'],
    ['a null byte in a filter', '/api/movies?director=a%00b'],
  ])('%s: 400', async (_name, url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toEqual(expect.any(String));
  });

  it.each([
    ['unsupported charset', { 'Content-Type': 'application/json; charset=foo' }, 415],
    ['unsupported encoding', { 'Content-Encoding': 'foo' }, 415],
    ['a body that is not really gzip', { 'Content-Encoding': 'gzip' }, 400],
  ])('%s', async (_name, headers, status) => {
    const res = await request(app)
      .post('/api/auth/login')
      .set({ 'Content-Type': 'application/json', ...headers })
      .send('{}');
    expect(res.status).toBe(status);
    expect(res.body.error.message).toEqual(expect.any(String));
  });

  it('rejects an empty update of a user', async () => {
    const { user, token } = await createUser('admin');
    const res = await request(app).patch(`/api/users/${user.id}`).set(auth(token)).send({});
    expect(res.status).toBe(400);
  });
});
