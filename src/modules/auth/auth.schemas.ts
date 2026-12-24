import { z } from '../../core/docs/openapi';
import { UserEntity } from '../users/user.schemas';

/** bcrypt ignores everything after 72 bytes, so a longer password would only be partly checked. */
const MAX_PASSWORD_BYTES = 72;

export const registerSchema = z
  .object({
    username: z.string().trim().min(2).max(50).openapi({ example: 'moviefan' }),
    email: z.string().trim().toLowerCase().email().openapi({ example: 'fan@example.com' }),
    password: z
      .string()
      .min(8)
      .refine((p) => Buffer.byteLength(p) <= MAX_PASSWORD_BYTES, {
        message: `Too long: the limit is ${MAX_PASSWORD_BYTES} bytes`,
      })
      .openapi({ example: 'secret123', maxLength: MAX_PASSWORD_BYTES }),
  })
  .openapi('RegisterInput');

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().openapi({ example: 'fan@example.com' }),
    password: z.string().min(1).openapi({ example: 'secret123' }),
  })
  .openapi('LoginInput');

export const AuthResponse = z
  .object({
    data: z.object({
      user: UserEntity,
      token: z.string().openapi({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6...' }),
    }),
  })
  .openapi('AuthResponse');

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
