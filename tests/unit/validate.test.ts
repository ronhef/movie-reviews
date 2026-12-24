import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AppError } from '../../src/core/errors/AppError';
import { validateBody, validateObjectIds } from '../../src/core/middlewares/validate';

const res = {} as Response;
const schema = z.object({
  name: z.string().min(2),
  tags: z.array(z.string()).optional(),
  address: z.object({ city: z.string() }).optional(),
});

function run(body: unknown) {
  const req = { body } as Request;
  const next = vi.fn();
  validateBody(schema)(req, res, next);
  return { req, next };
}

function errorOf(body: unknown): AppError {
  try {
    run(body);
  } catch (err) {
    return err as AppError;
  }
  throw new Error('expected validateBody to throw');
}

describe('validateBody', () => {
  it('drops unknown fields and calls next', () => {
    const { req, next } = run({ name: 'ab', role: 'admin' });
    expect(req.body).toEqual({ name: 'ab' });
    expect(next).toHaveBeenCalledExactlyOnceWith();
  });

  it('reports every invalid field with its full path', () => {
    const err = errorOf({ name: 'a', tags: ['ok', 1], address: { city: 5 } });
    expect(err.statusCode).toBe(400);
    expect((err.details as { path: string }[]).map((d) => d.path)).toEqual([
      'name',
      'tags.1',
      'address.city',
    ]);
  });

  it('says that a missing field is required, but not for a wrong type', () => {
    expect(errorOf({}).details).toEqual([{ path: 'name', message: 'This field is required' }]);
    expect(errorOf({ name: 5 }).details).toEqual([
      { path: 'name', message: expect.stringContaining('expected string') },
    ]);
  });

  it.each([[undefined], [[]], ['text']])('rejects a body of %j', (body) => {
    expect(errorOf(body).statusCode).toBe(400);
  });
});

describe('validateObjectIds', () => {
  const check = (id: string) => () =>
    validateObjectIds('id')({ params: { id } } as unknown as Request, res, vi.fn());

  it('accepts a 24-character hex id', () => {
    expect(check('507f1f77bcf86cd799439011')).not.toThrow();
  });

  it.each(['abc', '123', 'zzzzzzzzzzzzzzzzzzzzzzzz'])('rejects "%s" with 400', (id) => {
    expect(check(id)).toThrow(expect.objectContaining({ statusCode: 400, message: 'Invalid id' }));
  });
});
