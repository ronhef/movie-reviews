import SwaggerParser from '@apidevtools/swagger-parser';
import express from 'express';
import request from 'supertest';
import type { ZodObject } from 'zod';
import { createApp } from '../../src/app';
import { generateOpenApiDocument, registry } from '../../src/core/docs/openapi';
import { MovieEntity } from '../../src/modules/movies/movie.schemas';
import { ReviewEntity } from '../../src/modules/reviews/review.schemas';
import { UserEntity } from '../../src/modules/users/user.schemas';
import { useTestDb } from '../setup/db';
import { auth, createMovie, createUser } from '../helpers/factories';

interface Operation {
  tags?: string[];
  summary?: string;
  description?: string;
  security?: unknown[];
  requestBody?: unknown;
  parameters?: { name: string }[];
  responses: Record<string, { content?: Record<string, { example?: unknown }> }>;
}
type Handler = { stack?: { route?: { path: string; methods: object }; handle: Handler }[] };

/** Express doesn't keep the path a router was mounted at, so record it while the app is built. */
function buildAppAndListRoutes() {
  const mountPaths = new Map<unknown, string>();
  const use = express.Router.prototype.use;
  const spy = vi.spyOn(express.Router.prototype, 'use').mockImplementation(function (
    this: unknown,
    ...args: unknown[]
  ) {
    if (typeof args[0] === 'string')
      args.slice(1).forEach((h) => mountPaths.set(h, String(args[0])));
    return use.apply(this as never, args as never);
  });
  const app = createApp();
  spy.mockRestore();

  const routes: string[] = [];
  const walk = (router: Handler, prefix: string) => {
    for (const { route, handle } of router.stack ?? []) {
      if (route) {
        const path = (prefix + route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
        for (const method of Object.keys(route.methods)) routes.push(`${method} ${path}`);
      } else {
        walk(handle, prefix + (mountPaths.get(handle) ?? ''));
      }
    }
  };
  walk(app.router as unknown as Handler, '');
  return { app, routes };
}

const { app, routes } = buildAppAndListRoutes();
const doc = generateOpenApiDocument();
const operations = Object.entries(doc.paths).flatMap(([path, methods]) =>
  Object.entries(methods as Record<string, Operation>).map(
    ([method, op]) => [`${method} ${path}`, op] as const,
  ),
);

describe('OpenAPI document', () => {
  it('is served as JSON and as a page', async () => {
    const json = await request(app).get('/api-docs.json');
    expect(json.body).toEqual(JSON.parse(JSON.stringify(doc)));
    const page = await request(app).get('/api-docs/');
    expect(page.status).toBe(200);
    expect(page.text).toContain('swagger-ui');
  });

  it('is valid OpenAPI', async () => {
    // validate() resolves $refs in place, so give it a copy
    await expect(SwaggerParser.validate(structuredClone(doc) as never)).resolves.toBeDefined();
  });

  it('documents exactly the routes that exist under /api', () => {
    const api = routes.filter((r) => r.includes(' /api/')).map((r) => r.replace(' /api', ' '));
    expect(api.length).toBeGreaterThan(0);
    expect(operations.map(([name]) => name).sort()).toEqual(api.sort());
  });

  it('does not register routes twice when the app is created again', () => {
    const before = registry.definitions.length;
    createApp();
    expect(registry.definitions).toHaveLength(before);
    expect(generateOpenApiDocument()).toEqual(doc);
  });

  it('describes every tag that is used', () => {
    const used = new Set(operations.flatMap(([, op]) => op.tags ?? []));
    expect(doc.tags?.map((t) => t.name).sort()).toEqual([...used].sort());
  });
});

describe.each(operations)('Docs of %s', (_name, op) => {
  it('has a tag, a summary, a description and an example for every error', () => {
    expect(op.tags).toHaveLength(1);
    expect(op.summary).toBeTruthy();
    expect(op.description).toBeTruthy();
    for (const [status, response] of Object.entries(op.responses)) {
      if (Number(status) < 400) continue;
      expect(response.content?.['application/json'].example, status).toMatchObject({
        error: { message: expect.any(String) },
      });
    }
  });
});

it('documents 409 exactly on the routes that can refuse a duplicate', () => {
  const documented = operations.filter(([, op]) => '409' in op.responses).map(([name]) => name);
  expect(documented.sort()).toEqual([
    'patch /movies/{id}',
    'post /auth/register',
    'post /movies',
    'post /movies/{movieId}/reviews',
  ]);
});

describe('Docs against the running API', () => {
  useTestDb();

  // strict: also fails when the API returns a field the docs don't mention
  const strict = (entity: unknown) => (entity as ZodObject).strict();

  it('a route is marked as protected exactly when it refuses anonymous callers', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    for (const [name, op] of operations) {
      if (name === 'post /auth/login') continue; // its 401 means a wrong password
      const [method, path] = name.split(' ');
      const url = `/api${path.replace(/\{\w+\}/g, movie.id)}`;
      const res = await request(app)[method as 'get'](url).send({});
      expect(res.status === 401, name).toBe(Boolean(op.security));
      expect('401' in op.responses, name).toBe(Boolean(op.security));
    }
  });

  it('the documented shapes match what the API returns', async () => {
    const { token } = await createUser();
    const movie = await createMovie(app, token);
    strict(MovieEntity).parse(movie);

    const review = await request(app)
      .post(`/api/movies/${movie.id}/reviews`)
      .set(auth(token))
      .send({ rating: 8, text: 'Great' });
    strict(ReviewEntity).parse(review.body.data);

    const me = await request(app).get('/api/auth/me').set(auth(token));
    strict(UserEntity).parse(me.body.data);
  });
});
