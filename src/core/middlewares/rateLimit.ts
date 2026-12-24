import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/AppError';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
}

/**
 * Per-IP request limiter. Over the limit, it forwards a 429 AppError so the response
 * has the same `{ error }` shape as every other error. Each call has its own counter.
 */
export function createRateLimiter({ windowMs, max }: RateLimitOptions) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'Too many requests, please try again later'));
    },
  });
}
