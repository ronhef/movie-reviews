import {
  extendZodWithOpenApi,
  OpenAPIRegistry,
  OpenApiGeneratorV3,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

// Adds .openapi() to every zod schema. Modules import `z` from here so this always runs first.
extendZodWithOpenApi(z);
export { z };

/** Every route (generic or custom) registers its documentation here. */
export const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

export const ErrorSchema = z
  .object({
    error: z.object({
      message: z.string(),
      details: z.unknown().optional(),
    }),
  })
  .openapi('Error');

const errorDescriptions: Record<number, string> = {
  400: 'Invalid input',
  401: 'Missing or invalid token',
  403: 'Not allowed',
  404: 'Not found',
  409: 'Conflict (duplicate)',
  429: 'Too many requests',
};

/** Builds the `responses` entries for a list of error status codes. */
export function errorResponses(codes: number[]) {
  return Object.fromEntries(
    codes.map((code) => [
      code,
      {
        description: errorDescriptions[code] ?? 'Error',
        content: { 'application/json': { schema: ErrorSchema } },
      },
    ]),
  );
}

export const security = [{ bearerAuth: [] }];

export function generateOpenApiDocument() {
  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Movie Reviews API',
      version: '1.0.0',
      description: 'REST API for movies, reviews and ratings.',
    },
    servers: [{ url: '/api' }],
  });
}
