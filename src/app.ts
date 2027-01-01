import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { createContainer, type Container } from './container';
import { generateOpenApiDocument } from './core/docs/openapi';
import { errorHandler, notFoundHandler } from './core/middlewares/errorHandler';
import { createRateLimiter, type RateLimitOptions } from './core/middlewares/rateLimit';
import { createApiRouter } from './routes';

export interface AppOptions {
  /** Limit for the login and register routes. Defaults to the AUTH_RATE_LIMIT_* env vars. */
  authRateLimit?: RateLimitOptions;
  /** Limit for asking questions. Defaults to 10 a minute, because each one keeps the model busy. */
  questionRateLimit?: RateLimitOptions;
  /** Defaults to a new one. */
  container?: Container;
}

/** Builds the Express app without listening, so tests can use it with supertest. */
export function createApp(options: AppOptions = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Brute-force protection for the routes that accept passwords.
  const authLimiter = createRateLimiter(
    options.authRateLimit ?? {
      windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
      max: env.AUTH_RATE_LIMIT_MAX,
    },
  );
  app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
  app.use(
    '/api/questions',
    createRateLimiter(options.questionRateLimit ?? { windowMs: 60_000, max: 10 }),
  );

  app.use('/api', createApiRouter(options.container ?? createContainer()));

  // Routes must be registered before the document is generated.
  const openapi = generateOpenApiDocument();
  app.get('/api-docs.json', (_req, res) => {
    res.json(openapi);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
