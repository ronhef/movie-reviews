import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  access,
  authenticate,
  authorize,
  type AccessPolicy,
} from '../../src/core/middlewares/auth';
import type { AppError } from '../../src/core/errors/AppError';
import type { Role } from '../../src/core/auth/types';
import { signToken } from '../../src/core/auth/jwt';

const reqWith = (authorization?: string) => ({ headers: { authorization } }) as unknown as Request;
const res = () => ({ locals: {} }) as unknown as Response;

describe('authenticate', () => {
  it('sets req.user for a valid token', () => {
    const req = reqWith(`Bearer ${signToken({ id: 'u1', role: 'user' })}`);
    const next = vi.fn();
    authenticate(req, res(), next);
    expect(req.user).toEqual({ id: 'u1', role: 'user' });
    expect(next).toHaveBeenCalled();
  });

  it('accepts the scheme in any letter case', () => {
    const req = reqWith(`bearer ${signToken({ id: 'u1', role: 'user' })}`);
    authenticate(req, res(), vi.fn());
    expect(req.user?.id).toBe('u1');
  });

  it('signs tokens with the user id as sub, the role and an expiry', () => {
    const payload = jwt.decode(signToken({ id: 'u1', role: 'admin' })) as jwt.JwtPayload;
    expect(payload).toMatchObject({ sub: 'u1', role: 'admin' });
    expect(payload.exp! - payload.iat!).toBe(60 * 60); // JWT_EXPIRES_IN=1h in tests/setup/env.ts
  });

  it.each([
    ['no header', undefined],
    ['empty token', 'Bearer '],
    [
      'unsigned token',
      `Bearer ${jwt.sign({ role: 'admin' }, '', { subject: 'u1', algorithm: 'none' })}`,
    ],
    [
      'another algorithm',
      `Bearer ${jwt.sign({ role: 'user' }, 'test-secret', { subject: 'u1', algorithm: 'HS512' })}`,
    ],
    ['unknown role', `Bearer ${jwt.sign({ role: 'root' }, 'test-secret', { subject: 'u1' })}`],
    ['no subject', `Bearer ${jwt.sign({ role: 'user' }, 'test-secret')}`],
    ['wrong scheme', 'Basic abc'],
    ['garbage token', 'Bearer not-a-jwt'],
    ['wrong secret', `Bearer ${jwt.sign({ role: 'user' }, 'other', { subject: 'u1' })}`],
    [
      'expired',
      `Bearer ${jwt.sign({ role: 'user' }, 'test-secret', { subject: 'u1', expiresIn: -10 })}`,
    ],
  ])('rejects %s with 401', (_name, header) => {
    expect(() => authenticate(reqWith(header), res(), vi.fn())).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });
});

describe('authorize', () => {
  it('allows a listed role and blocks others with 403', () => {
    const next = vi.fn();
    authorize('admin')({ user: { id: 'a', role: 'admin' } } as Request, res(), next);
    expect(next).toHaveBeenCalled();

    expect(() =>
      authorize('admin')({ user: { id: 'u', role: 'user' } } as Request, res(), vi.fn()),
    ).toThrow(expect.objectContaining({ statusCode: 403 }));
  });

  it('answers 401 when nobody is logged in', () => {
    expect(() => authorize('admin')({} as Request, res(), vi.fn())).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });
});

describe('access: who gets through each policy', () => {
  /** Runs the whole chain and returns the status it ends with (200 = reached the handler). */
  function run(policy: AccessPolicy, role?: Role): number {
    const req = reqWith(role && `Bearer ${signToken({ id: 'u1', role })}`);
    const response = res();
    try {
      for (const middleware of access(policy)) {
        const next = vi.fn();
        middleware(req, response, next);
        if (next.mock.calls.length !== 1) return 0;
      }
      return 200;
    } catch (err) {
      return (err as AppError).statusCode;
    }
  }

  it.each<[string, AccessPolicy, number, number, number]>([
    // name, policy, anonymous, user, admin
    ['public', 'public', 200, 200, 200],
    ['authenticated', 'authenticated', 401, 200, 200],
    ['owner (ownership itself is checked in the service)', 'owner', 401, 200, 200],
    ['ownerOnly (same)', 'ownerOnly', 401, 200, 200],
    ['admin only', ['admin'], 401, 403, 200],
    ['several roles', ['user', 'admin'], 401, 200, 200],
  ])('%s', (_name, policy, anonymous, user, admin) => {
    expect(run(policy)).toBe(anonymous);
    expect(run(policy, 'user')).toBe(user);
    expect(run(policy, 'admin')).toBe(admin);
  });
});

describe('access', () => {
  it('maps policies to middleware chains', () => {
    expect(access('public')).toHaveLength(0);
    expect(access('authenticated')).toEqual([authenticate]);
    expect(access('owner')).toHaveLength(2);
    expect(access(['admin'])).toHaveLength(2);
  });

  it("'owner' flags the request for the ownership check", () => {
    const r = res();
    access('owner')[1]({} as Request, r, vi.fn());
    expect(r.locals).toEqual({ enforceOwnership: true, ownerOnly: false });

    const strict = res();
    access('ownerOnly')[1]({} as Request, strict, vi.fn());
    expect(strict.locals).toEqual({ enforceOwnership: true, ownerOnly: true });
  });
});
