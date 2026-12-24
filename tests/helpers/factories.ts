import request from 'supertest';
import type { Express } from 'express';
import { signToken } from '../../src/core/auth/jwt';
import type { Role } from '../../src/core/auth/types';
import { UserModel } from '../../src/modules/users/user.model';

let counter = 0;
const unique = () => `${Date.now()}${counter++}`;

/** Inserts a user straight into the DB and returns it with a valid token. */
export async function createUser(role: Role = 'user') {
  const id = unique();
  const user = await UserModel.create({
    username: `user${id}`,
    email: `user${id}@example.com`,
    passwordHash: 'not-used-in-these-tests',
    role,
  });
  return { user, token: signToken({ id: user.id, role }) };
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** A valid movie body. The title is unique, because a repeated title and year is rejected. */
export function movieInput(overrides: Record<string, unknown> = {}) {
  return {
    title: `Movie ${unique()}`,
    releaseYear: 1999,
    genres: ['Action', 'Sci-Fi'],
    director: 'The Wachowskis',
    actors: ['Keanu Reeves'],
    description: 'A hacker learns the truth about reality.',
    ...overrides,
  };
}

/** Creates a movie through the API and returns its JSON. */
export async function createMovie(
  app: Express,
  token: string,
  overrides: Record<string, unknown> = {},
) {
  const res = await request(app).post('/api/movies').set(auth(token)).send(movieInput(overrides));
  if (res.status !== 201)
    throw new Error(`createMovie failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
}
