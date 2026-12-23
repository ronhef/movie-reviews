import type { ZodType } from 'zod';
import type { AccessPolicy } from '../middlewares/auth';
import { errorResponses, registry, security, z } from '../docs/openapi';
import { rangeParams } from '../query/listQuery';
import type { CrudAction, CrudOptions } from './createCrudRouter';

const toOpenApiPath = (expressPath: string) => expressPath.replace(/:(\w+)/g, '{$1}');
const pathParams = (expressPath: string) => [...expressPath.matchAll(/:(\w+)/g)].map((m) => m[1]);

function paramsSchema(names: string[]) {
  if (names.length === 0) return undefined;
  return z.object(
    Object.fromEntries(
      names.map((n) => [n, z.string().openapi({ example: '665f1c2e8b3f4a0012345678' })]),
    ),
  );
}

function listQuerySchema(options: CrudOptions<unknown>) {
  const cfg = options.list ?? {};
  const shape: Record<string, ZodType> = {
    page: z.number().int().min(1).optional().openapi({ description: 'Page number (default 1)' }),
    limit: z
      .number()
      .int()
      .min(1)
      .optional()
      .openapi({
        description: `Page size (default ${cfg.defaultLimit ?? 20}, max ${cfg.maxLimit ?? 100})`,
      }),
  };
  if (cfg.sortable?.length) {
    shape.sort = z
      .string()
      .optional()
      .openapi({
        description: `Comma separated; prefix with "-" for descending. Fields: ${cfg.sortable.join(', ')}`,
      });
  }
  if (cfg.searchable?.length) {
    shape.search = z
      .string()
      .optional()
      .openapi({ description: `Case-insensitive partial match in: ${cfg.searchable.join(', ')}` });
  }
  for (const [field, type] of Object.entries(cfg.filterable ?? {})) {
    const base = type === 'number' ? z.number() : type === 'boolean' ? z.boolean() : z.string();
    const note = type === 'string' ? ' (case-insensitive)' : '';
    shape[field] = base.optional().openapi({
      description: `Exact match on ${field}${note}. Repeat the parameter to match any of several values`,
    });
    if (type === 'number') {
      const { min, max } = rangeParams(field);
      shape[min] = z
        .number()
        .optional()
        .openapi({ description: `Lowest ${field}, inclusive` });
      shape[max] = z
        .number()
        .optional()
        .openapi({ description: `Highest ${field}, inclusive` });
    }
  }
  return z.object(shape);
}

/** Registers Swagger docs for the endpoints a CRUD router exposes. */
export function registerCrudDocs<T>(
  expressPath: string,
  options: CrudOptions<T>,
  policyOf: (a: CrudAction) => AccessPolicy,
): void {
  if (!options.docs) return;
  const { tag, resourceName } = options.docs;
  const actions = new Set(options.actions ?? ['list', 'get', 'create', 'update', 'remove']);
  const base = toOpenApiPath(expressPath);
  const parentParams = pathParams(expressPath);
  const entity = options.schemas.entity ?? z.object({}).passthrough();
  const json = (schema: ZodType) => ({ 'application/json': { schema } });

  const authBits = (a: CrudAction) => {
    const p = policyOf(a);
    if (p === 'public') return { errors: [] as number[], security: undefined };
    return { errors: p === 'authenticated' ? [401] : [401, 403], security };
  };
  const notFound = parentParams.length ? [404] : [];

  if (actions.has('list')) {
    const auth = authBits('list');
    registry.registerPath({
      method: 'get',
      path: base,
      tags: [tag],
      summary: `List ${resourceName}s`,
      security: auth.security,
      request: {
        params: paramsSchema(parentParams),
        query: listQuerySchema(options as CrudOptions<unknown>),
      },
      responses: {
        200: {
          description: 'A page of results',
          content: json(
            z.object({
              data: z.array(entity),
              meta: z.object({
                total: z.number(),
                page: z.number(),
                limit: z.number(),
                totalPages: z.number(),
              }),
            }),
          ),
        },
        ...errorResponses([400, ...auth.errors, ...notFound]),
      },
    });
  }

  if (actions.has('create') && options.schemas.create) {
    const auth = authBits('create');
    registry.registerPath({
      method: 'post',
      path: base,
      tags: [tag],
      summary: `Create a ${resourceName}`,
      security: auth.security,
      request: {
        params: paramsSchema(parentParams),
        body: { content: json(options.schemas.create) },
      },
      responses: {
        201: { description: 'Created', content: json(z.object({ data: entity })) },
        ...errorResponses([400, ...auth.errors, ...notFound, 409]),
      },
    });
  }

  const itemPath = `${base}/{id}`;
  const itemParams = paramsSchema([...parentParams, 'id']);

  if (actions.has('get')) {
    const auth = authBits('get');
    registry.registerPath({
      method: 'get',
      path: itemPath,
      tags: [tag],
      summary: `Get a ${resourceName} by id`,
      security: auth.security,
      request: { params: itemParams },
      responses: {
        200: { description: 'Found', content: json(z.object({ data: entity })) },
        ...errorResponses([400, ...auth.errors, 404]),
      },
    });
  }

  if (actions.has('update') && options.schemas.update) {
    const auth = authBits('update');
    registry.registerPath({
      method: 'patch',
      path: itemPath,
      tags: [tag],
      summary: `Update a ${resourceName}`,
      security: auth.security,
      request: { params: itemParams, body: { content: json(options.schemas.update) } },
      responses: {
        200: { description: 'Updated', content: json(z.object({ data: entity })) },
        ...errorResponses([400, ...auth.errors, 404, 409]),
      },
    });
  }

  if (actions.has('remove')) {
    const auth = authBits('remove');
    registry.registerPath({
      method: 'delete',
      path: itemPath,
      tags: [tag],
      summary: `Delete a ${resourceName}`,
      security: auth.security,
      request: { params: itemParams },
      responses: { 204: { description: 'Deleted' }, ...errorResponses([400, ...auth.errors, 404]) },
    });
  }
}
