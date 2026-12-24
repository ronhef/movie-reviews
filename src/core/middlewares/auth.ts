import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { verifyToken } from '../auth/jwt';
import type { Role } from '../auth/types';

/** Requires a valid "Authorization: Bearer <token>" header and sets req.user. */
export const authenticate: RequestHandler = (req, _res, next) => {
  // The scheme name is case-insensitive (RFC 7235)
  const token = req.headers.authorization?.match(/^Bearer +(\S+)$/i)?.[1];
  if (!token) throw AppError.unauthorized('Missing bearer token');
  try {
    req.user = verifyToken(token);
  } catch {
    throw AppError.unauthorized('Invalid or expired token');
  }
  next();
};

/** Must run after authenticate. Allows only the given roles. */
export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) throw AppError.forbidden();
    next();
  };

/**
 * Who may call an endpoint:
 * - 'public'        anyone
 * - 'authenticated' any logged-in user
 * - 'owner'         the user who created the resource, or an admin (checked in the service)
 * - 'ownerOnly'     like 'owner', but an admin gets no special right
 * - Role[]          logged-in users with one of these roles
 */
export type AccessPolicy = 'public' | 'authenticated' | 'owner' | 'ownerOnly' | readonly Role[];

export function access(policy: AccessPolicy): RequestHandler[] {
  if (policy === 'public') return [];
  if (policy === 'authenticated') return [authenticate];
  if (policy === 'owner' || policy === 'ownerOnly') {
    return [
      authenticate,
      (_req, res, next) => {
        res.locals.enforceOwnership = true;
        res.locals.ownerOnly = policy === 'ownerOnly';
        next();
      },
    ];
  }
  return [authenticate, authorize(...policy)];
}
