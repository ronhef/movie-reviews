import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { ROLES, type AuthUser } from './types';

const ALGORITHM = 'HS256';

export function signToken(user: AuthUser): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** Throws if the token is invalid, expired or malformed. */
export function verifyToken(token: string): AuthUser {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
  if (typeof payload === 'string' || !payload.sub || !ROLES.includes(payload.role)) {
    throw new Error('Malformed token payload');
  }
  return { id: payload.sub, role: payload.role };
}
