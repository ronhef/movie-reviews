import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createUser } from '../helpers/factories';
import { UserModel } from '../../src/modules/users/user.model';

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

  it('stores a bcrypt hash and never returns it', async () => {
    const reg = await request(app).post('/api/auth/register').send(credentials);
    const login = await request(app).post('/api/auth/login').send(credentials);
    const me = await request(app).get('/api/auth/me').set(auth(login.body.data.token));
    const admin = await createUser('admin');
    const list = await request(app).get('/api/users').set(auth(admin.token));

    const saved = await UserModel.findOne({ email: 'fan@example.com' }).select('+passwordHash');
    expect(await bcrypt.compare(credentials.password, saved!.passwordHash)).toBe(true);
    for (const res of [reg, login, me, list]) {
      expect(res.status).toBeLessThan(300);
      expect(res.text).not.toContain('passwordHash');
      expect(res.text).not.toContain(saved!.passwordHash);
      expect(res.text).not.toContain(credentials.password);
    }
  });

  it('ignores a role sent in the register body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, role: 'admin' });
    expect(res.body.data.user.role).toBe('user');
  });

  it('rejects a duplicate email with 409, in any letter case', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, email: 'FAN@example.COM' });
    expect(res.status).toBe(409);
  });

  it('creates one user when the same email registers twice at once', async () => {
    const register = () => request(app).post('/api/auth/register').send(credentials);
    const statuses = (await Promise.all([register(), register()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it.each([
    ['7 characters', 'x'.repeat(7), 400],
    ['8 characters', 'x'.repeat(8), 201],
    ['72 bytes', 'x'.repeat(72), 201],
    ['73 bytes', 'x'.repeat(73), 400],
    ['37 Hebrew letters (74 bytes)', 'א'.repeat(37), 400],
  ])('password of %s', async (_name, password, status) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, password });
    expect(res.status).toBe(status);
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

  it('hashes for an unknown email too, so timing does not reveal who is registered', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');
    await request(app).post('/api/auth/login').send({ email: 'x@y.com', password: 'bad-pass' });
    expect(compare).toHaveBeenCalledOnce();
    compare.mockRestore();
  });

  it('rejects the token of a deleted user with 401', async () => {
    const { user, token } = await createUser();
    await user.deleteOne();
    expect((await request(app).get('/api/auth/me').set(auth(token))).status).toBe(401);
  });

  it('requires a token for /me', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });
});
