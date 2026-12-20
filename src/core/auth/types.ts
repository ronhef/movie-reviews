export const ROLES = ['user', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** The identity carried inside the JWT and attached to req.user. */
export interface AuthUser {
  id: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
