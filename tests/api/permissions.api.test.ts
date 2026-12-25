import request from 'supertest';
import { createApp } from '../../src/app';
import { useTestDb } from '../setup/db';
import { auth, createMovie, createUser, movieInput } from '../helpers/factories';

useTestDb();
const app = createApp();

/** One movie and one review by `creator`, plus an unrelated user and an admin. */
async function world() {
  const creator = await createUser();
  const stranger = await createUser();
  const admin = await createUser('admin');
  const movie = await createMovie(app, creator.token);
  const review = await request(app)
    .post(`/api/movies/${movie.id}/reviews`)
    .set(auth(creator.token))
    .send({ rating: 7 });
  const tokens = {
    anonymous: undefined,
    user: stranger.token,
    creator: creator.token,
    admin: admin.token,
  };
  return {
    tokens,
    ids: { movie: movie.id, review: review.body.data.id as string, user: creator.user.id },
  };
}

type World = Awaited<ReturnType<typeof world>>;
type Caller = keyof World['tokens'];
type Method = 'get' | 'post' | 'patch' | 'delete';
type Row = [Method, (ids: World['ids']) => string, object | undefined, Record<Caller, number>];

const everyone = { anonymous: 200, user: 200, creator: 200, admin: 200 };
const creatorOrAdmin = (ok: number) => ({ anonymous: 401, user: 403, creator: ok, admin: ok });
const adminOnly = (ok: number) => ({ anonymous: 401, user: 403, creator: 403, admin: ok });

// The table in the README ("Permissions")
const rows: Row[] = [
  ['get', () => '/movies', undefined, everyone],
  ['get', (i) => `/movies/${i.movie}`, undefined, everyone],
  ['get', (i) => `/movies/${i.movie}/reviews`, undefined, everyone],
  ['get', () => '/reviews', undefined, everyone],
  ['get', (i) => `/reviews/${i.review}`, undefined, everyone],
  ['get', () => '/auth/me', undefined, { ...everyone, anonymous: 401 }],
  ['delete', () => '/auth/me', undefined, { anonymous: 401, user: 204, creator: 204, admin: 403 }],
  ['post', () => '/movies', movieInput(), { anonymous: 401, user: 201, creator: 201, admin: 201 }],
  [
    'post',
    (i) => `/movies/${i.movie}/reviews`,
    { rating: 5 },
    // 409: allowed to review, but this creator already did
    { anonymous: 401, user: 201, creator: 409, admin: 201 },
  ],
  ['patch', (i) => `/movies/${i.movie}`, { title: 'New' }, creatorOrAdmin(200)],
  ['patch', (i) => `/reviews/${i.review}`, { rating: 3 }, { ...creatorOrAdmin(200), admin: 403 }],
  ['delete', (i) => `/reviews/${i.review}`, undefined, creatorOrAdmin(204)],
  ['delete', (i) => `/movies/${i.movie}`, undefined, creatorOrAdmin(204)],
  ['get', () => '/users', undefined, adminOnly(200)],
  ['get', (i) => `/users/${i.user}`, undefined, adminOnly(200)],
  // The creator is this user: nobody but an admin edits an account, not even its owner
  ['patch', (i) => `/users/${i.user}`, { username: 'renamed' }, adminOnly(200)],
  ['delete', (i) => `/users/${i.user}`, undefined, adminOnly(204)],
];

const placeholders = { movie: ':movie', review: ':review', user: ':user' };
const cases = rows.flatMap(([method, path, body, expected]) =>
  (Object.keys(expected) as Caller[]).map((caller) => ({
    name: `${method.toUpperCase()} ${path(placeholders)} as ${caller} -> ${expected[caller]}`,
    method,
    path,
    body,
    caller,
    status: expected[caller],
  })),
);

describe('Permission matrix', () => {
  it.each(cases)('$name', async ({ method, path, body, caller, status }) => {
    const { tokens, ids } = await world();
    const token = tokens[caller];
    const req = request(app)[method](`/api${path(ids)}`);
    if (token) req.set(auth(token));
    expect((await req.send(body)).status).toBe(status);
  });
});
