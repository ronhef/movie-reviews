import { ROLES } from '../../core/auth/types';
import { idExample, timestamp, z } from '../../core/docs/openapi';

export const UserEntity = z
  .object({
    id: z.string().openapi({ example: idExample }),
    username: z.string().openapi({ example: 'moviefan' }),
    email: z.string().email().openapi({ example: 'fan@example.com' }),
    role: z.enum(ROLES).openapi({ example: 'user' }),
    createdAt: timestamp(),
    updatedAt: timestamp(),
  })
  .openapi('User');

/** What an admin may change on a user. */
export const updateUserSchema = z
  .object({
    username: z.string().trim().min(2).max(50).optional().openapi({ example: 'moviefan' }),
    role: z.enum(ROLES).optional().openapi({ example: 'user' }),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .openapi('UpdateUser');
