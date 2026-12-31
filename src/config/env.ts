import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  // A unit is required: jsonwebtoken reads a bare "3600" as milliseconds, and throws on "abc"
  // only when the first token is signed.
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+(s|m|h|d|w|y)$/, 'JWT_EXPIRES_IN must be a number and a unit, e.g. 15m, 12h, 1d')
    .default('1d'),
  /** Max requests per window to /api/auth/login and /api/auth/register, per IP. */
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  /** Which version analyzes the reviews. */
  ANALYZER: z.enum(['rules', 'llm-basic', 'llm-improved']).default('llm-improved'),
  /** Which version searches for the answer to a question. */
  RETRIEVER: z.enum(['none']).default('none'),
  /** The defaults are in OllamaClient. */
  OLLAMA_URL: z.url({ protocol: /^https?$/ }).optional(),
  OLLAMA_MODEL: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Validates raw environment variables; throws one readable error listing every problem. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return parsed.data;
}

export const env = parseEnv(process.env);
