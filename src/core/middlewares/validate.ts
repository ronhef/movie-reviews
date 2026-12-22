import type { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import type { z, ZodError, ZodType } from 'zod';
import { AppError } from '../errors/AppError';

/** zod's default for a missing field is "expected string, received undefined". */
const missingFieldMessage: z.core.$ZodErrorMap = (issue) =>
  issue.code === 'invalid_type' && issue.input === undefined ? 'This field is required' : undefined;

export function formatZodError(error: ZodError) {
  return error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

/**
 * Validates req.body against a zod schema and replaces it with the parsed value.
 * Unknown fields are dropped, not rejected, so they never reach the service.
 */
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {}, { error: missingFieldMessage });
    if (!result.success)
      throw AppError.badRequest('Validation failed', formatZodError(result.error));
    req.body = result.data;
    next();
  };

/** Rejects requests whose route params are not valid MongoDB ObjectIds. */
export const validateObjectIds =
  (...params: string[]): RequestHandler =>
  (req, _res, next) => {
    for (const param of params) {
      if (!isValidObjectId(req.params[param])) throw AppError.badRequest(`Invalid ${param}`);
    }
    next();
  };
