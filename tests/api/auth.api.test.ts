import request from 'supertest';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth } from '../helpers/factories';

useTestDb();
const app = createApp();

const credentials = { username: 'fan', email: 'Fan@Example.com', password: 'secret123' };

describe('Auth API', () => {
  it('registers, logs in and returns the current user', async () => {
    const reg = await request(app).post('/api/auth/register').send(credentials);
    expect(reg.status).toBe(201);
    expect(reg.body.data.user).toMatchObject({
      username: 'fan',
      email: 'fan@example.com',
      role: 'user',
    });
    expect(reg.body.data.user.passwordHash).toBeUndefined();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'fan@example.com', password: 'secret123' });
    expect(login.status).toBe(200);

    const me = await request(app).get('/api/auth/me').set(auth(login.body.data.token));
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('fan@example.com');
  });

  it('ignores a role sent in the register body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, role: 'admin' });
    expect(res.body.data.user.role).toBe('user');
  });

  it('rejects a duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const res = await request(app).post('/api/auth/register').send(credentials);
    expect(res.status).toBe(409);
  });

  it('rejects invalid input with 400 and field details', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nope', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(
      expect.arrayContaining(['username', 'email', 'password']),
    );
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: credentials.email, password: 'bad-pass' });
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'x@y.com', password: 'bad-pass' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('requires a token for /me', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });
});
