import { z } from '../../core/docs/openapi';
import { UserEntity } from '../users/user.schemas';

export const registerSchema = z
  .object({
    username: z.string().trim().min(2).max(50).openapi({ example: 'moviefan' }),
    email: z.string().trim().toLowerCase().email().openapi({ example: 'fan@example.com' }),
    password: z.string().min(8).max(100).openapi({ example: 'secret123' }),
  })
  .openapi('RegisterInput');

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().openapi({ example: 'fan@example.com' }),
    password: z.string().min(1).openapi({ example: 'secret123' }),
  })
  .openapi('LoginInput');

export const AuthResponse = z
  .object({ data: z.object({ user: UserEntity, token: z.string() }) })
  .openapi('AuthResponse');

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
