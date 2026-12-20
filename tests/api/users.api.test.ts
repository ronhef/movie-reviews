import request from 'supertest';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createUser } from '../helpers/factories';

useTestDb();
const app = createApp();

describe('Users API (admin only)', () => {
  it('blocks regular users and anonymous callers', async () => {
    const { token } = await createUser();
    expect((await request(app).get('/api/users')).status).toBe(401);
    expect((await request(app).get('/api/users').set(auth(token))).status).toBe(403);
  });

  it('lets an admin list users and change a role', async () => {
    const admin = await createUser('admin');
    const { user } = await createUser();

    const list = await request(app).get('/api/users?role=user').set(auth(admin.token));
    expect(list.status).toBe(200);
    expect(list.body.data.map((u: { id: string }) => u.id)).toEqual([user.id]);
    expect(list.body.data[0].passwordHash).toBeUndefined();

    const res = await request(app)
      .patch(`/api/users/${user.id}`)
      .set(auth(admin.token))
      .send({ role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('admin');
  });

  it('does not expose POST /api/users', async () => {
    const admin = await createUser('admin');
    expect((await request(app).post('/api/users').set(auth(admin.token)).send({})).status).toBe(
      404,
    );
  });
});
