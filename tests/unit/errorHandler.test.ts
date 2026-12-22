import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../../src/core/errors/AppError';
import { errorHandler } from '../../src/core/middlewares/errorHandler';

function handle(err: unknown, headersSent = false) {
  const res = { headersSent, status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  errorHandler(err, {} as Request, res as unknown as Response, next);
  return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0]?.[0], next };
}

const Sample = mongoose.model(
  'ErrorHandlerSample',
  new mongoose.Schema({ name: { type: String, required: true }, age: { type: Number, min: 0 } }),
);

describe('errorHandler', () => {
  it.each([
    [AppError.badRequest('m'), 400],
    [AppError.unauthorized('m'), 401],
    [AppError.forbidden('m'), 403],
    [AppError.notFound('m'), 404],
    [AppError.conflict('m'), 409],
  ])('maps %s to its status', (err, status) => {
    expect(handle(err)).toMatchObject({ status, body: { error: { message: 'm' } } });
  });

  it('passes on the details of an AppError', () => {
    expect(handle(AppError.badRequest('m', [{ path: 'a' }])).body.error.details).toEqual([
      { path: 'a' },
    ]);
  });

  it('maps a Mongoose ValidationError to 400 with every field', async () => {
    const err = await new Sample({ age: -1 }).validate().catch((e: unknown) => e);
    const { status, body } = handle(err);
    expect(status).toBe(400);
    expect(body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['age', 'name']);
  });

  it('maps a Mongoose CastError to 400', () => {
    expect(handle(new mongoose.Error.CastError('ObjectId', 'x', 'movie'))).toMatchObject({
      status: 400,
      body: { error: { message: 'Invalid movie' } },
    });
  });

  it('maps a duplicate key to 409 without echoing the value', () => {
    const { status, body } = handle({ code: 11000, keyValue: { email: 'a@b.co' } });
    expect(status).toBe(409);
    expect(body.error.details).toEqual({ fields: ['email'] });
  });

  it('keeps the 4xx status of an error raised by Express', () => {
    const err = Object.assign(new Error('unsupported charset "FOO"'), { status: 415 });
    expect(handle(err)).toMatchObject({
      status: 415,
      body: { error: { message: 'unsupported charset "FOO"' } },
    });
  });

  it.each([
    ['an Error', new Error('secret connection string')],
    ['an error with a 5xx status', Object.assign(new Error('secret'), { status: 503 })],
    ['a string', 'secret'],
    ['undefined', undefined],
  ])('hides the content of %s behind a generic 500', (_name, err) => {
    const { status, body } = handle(err);
    expect(status).toBe(500);
    expect(body).toEqual({ error: { message: 'Internal server error', details: undefined } });
  });

  it('logs unexpected errors outside the test environment', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error('boom');
    handle(err);
    handle(AppError.notFound());
    expect(log).toHaveBeenCalledExactlyOnceWith(err);
    log.mockRestore();
    vi.unstubAllEnvs();
  });

  it('delegates to Express when the response has already started', () => {
    const err = new Error('late');
    const { status, next } = handle(err, true);
    expect(status).toBeUndefined();
    expect(next).toHaveBeenCalledWith(err);
  });
});
