import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { createContainer } from './container';
import { generateOpenApiDocument } from './core/docs/openapi';
import { errorHandler, notFoundHandler } from './core/middlewares/errorHandler';
import { createApiRouter } from './routes';

/** Builds the Express app without listening, so tests can use it with supertest. */
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', createApiRouter(createContainer()));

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
