import { ROLES } from '../../core/auth/types';
import { z } from '../../core/docs/openapi';

export const UserEntity = z
  .object({
    id: z.string(),
    username: z.string(),
    email: z.string().email(),
    role: z.enum(ROLES),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('User');

/** What an admin may change on a user. */
export const updateUserSchema = z
  .object({
    username: z.string().trim().min(2).max(50).optional(),
    role: z.enum(ROLES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .openapi('UpdateUser');
