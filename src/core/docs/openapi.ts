import {
  extendZodWithOpenApi,
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  type RouteConfig,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

// Adds .openapi() to every zod schema. Modules import `z` from here so this always runs first.
extendZodWithOpenApi(z);
export { z };

/**
 * Keeps one entry per method and path. The registry is shared by the whole process, so with
 * the library's default, every extra createApp() call would register all the routes again.
 */
class DocsRegistry extends OpenAPIRegistry {
  private readonly routes = new Map<string, RouteConfig>();

  override registerPath(route: RouteConfig) {
    this.routes.set(`${route.method} ${route.path}`, route);
    return route;
  }

  override get definitions() {
    const routes = [...this.routes.values()].map((route) => ({ type: 'route' as const, route }));
    return [...super.definitions, ...routes];
  }
}

/** Every route (generic or custom) registers its documentation here. */
export const registry = new DocsRegistry();

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'The `token` returned by register or login, without the word "Bearer".',
});

export const ErrorSchema = z
  .object({
    error: z.object({
      message: z.string(),
      details: z.unknown().optional(),
    }),
  })
  .openapi('Error');

/** Shared by the entity schemas, so the example responses look real. */
export const idExample = '665f1c2e8b3f4a0012345678';
export const timestamp = () =>
  z.string().openapi({ format: 'date-time', example: '2026-01-15T18:30:00.000Z' });

const errorDocs: Record<number, { description: string; message: string }> = {
  400: { description: 'Invalid input', message: 'Invalid id' },
  401: { description: 'Not logged in', message: 'Missing bearer token' },
  403: {
    description: 'Not allowed',
    message: 'You do not have permission to perform this action',
  },
  404: { description: 'Not found', message: 'Resource not found' },
  409: { description: 'Conflict with existing data', message: 'Duplicate value' },
  413: { description: 'Body over 100kb', message: 'Request body too large' },
  429: {
    description: 'Too many requests',
    message: 'Too many requests, please try again later',
  },
  500: { description: 'Unexpected server error', message: 'Internal server error' },
  503: {
    description: 'The language model is not available',
    message: 'The language model is not available, please try again later',
  },
};

/** An example error: just the message, or the message with details. */
export type ErrorExample = string | { message: string; details?: unknown };

/** Errors any endpoint with a JSON body can return. */
export const BODY_ERRORS = [400, 413];

export const validationExample = (path: string, message = 'This field is required') => ({
  message: 'Validation failed',
  details: [{ path, message }],
});

/**
 * Builds the `responses` entries for a list of error status codes, plus 500.
 * `examples` replaces the default example of a code, e.g. { 404: 'Movie not found' }.
 */
export function errorResponses(codes: number[], examples: Record<number, ErrorExample> = {}) {
  return Object.fromEntries(
    [...new Set([...codes, 500])].map((code) => {
      const { description, message } = errorDocs[code];
      const custom = examples[code] ?? message;
      const error = typeof custom === 'string' ? { message: custom } : custom;
      return [
        code,
        {
          description,
          content: { 'application/json': { schema: ErrorSchema, example: { error } } },
        },
      ];
    }),
  );
}

export const security = [{ bearerAuth: [] }];

const API_DESCRIPTION = `REST API for movies, reviews and ratings.

**Trying the protected routes**
1. Call \`POST /auth/register\` or \`POST /auth/login\` and copy the \`token\` from the response.
2. Click **Authorize**, paste the token and confirm.
3. Routes with a lock now send it. It stops working when it expires, so log in again if you get 401.

**Responses:** \`{ data }\` for one item, \`{ data, meta }\` for a list, \`{ error: { message, details? } }\` for an error.`;

export function generateOpenApiDocument() {
  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Movie Reviews API',
      version: '1.0.0',
      description: API_DESCRIPTION,
    },
    tags: [
      { name: 'Auth', description: 'Register, log in, and see who is logged in' },
      { name: 'Users', description: 'User management, for admins only' },
      { name: 'Movies', description: 'Anyone can read. The creator or an admin can edit' },
      { name: 'Reviews', description: 'Ratings from 1 to 10, one review per user per movie' },
      { name: 'Questions', description: 'Ask about the movies in your own words' },
    ],
    servers: [{ url: '/api' }],
  });
}
