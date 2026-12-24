import type { ZodType } from 'zod';
import { BODY_ERRORS, idExample, validationExample, type ErrorExample } from '../docs/openapi';
import type { AccessPolicy } from '../middlewares/auth';
import { errorResponses, registry, security, z } from '../docs/openapi';
import { rangeParams } from '../query/listQuery';
import type { CrudAction, CrudOptions } from './createCrudRouter';

const toOpenApiPath = (expressPath: string) => expressPath.replace(/:(\w+)/g, '{$1}');
const pathParams = (expressPath: string) => [...expressPath.matchAll(/:(\w+)/g)].map((m) => m[1]);

function paramsSchema(names: string[]) {
  if (names.length === 0) return undefined;
  return z.object(
    Object.fromEntries(names.map((n) => [n, z.string().openapi({ example: idExample })])),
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

function accessNote(policy: AccessPolicy): string {
  if (policy === 'public') return 'No login needed.';
  if (policy === 'authenticated') return 'Requires login.';
  if (policy === 'owner') return 'Only the creator or an admin.';
  if (policy === 'ownerOnly') return 'Only the creator.';
  return `Only for: ${policy.join(', ')}.`;
}

function accessErrors(policy: AccessPolicy): number[] {
  if (policy === 'public') return [];
  return policy === 'authenticated' ? [401] : [401, 403];
}

/** Registers Swagger docs for the endpoints a CRUD router exposes. */
export function registerCrudDocs<T>(
  expressPath: string,
  options: CrudOptions<T>,
  policyOf: (a: CrudAction) => AccessPolicy,
): void {
  if (!options.docs) return;
  const { tag, resourceName, notes = {} } = options.docs;
  const actions = new Set(options.actions ?? ['list', 'get', 'create', 'update', 'remove']);
  const base = toOpenApiPath(expressPath);
  const itemPath = `${base}/{id}`;
  const parentParams = pathParams(expressPath);
  const parentParamsSchema = paramsSchema(parentParams);
  const itemParams = paramsSchema([...parentParams, 'id']);
  const entity = options.schemas.entity ?? z.object({}).passthrough();
  const json = (schema: ZodType) => ({ 'application/json': { schema } });
  const item = json(z.object({ data: entity }));

  const label = resourceName[0].toUpperCase() + resourceName.slice(1);
  const parent = options.parent;
  const invalidBody = validationExample('fieldName', 'Why the value was rejected');

  /** The parts every action has: access, description and errors, plus the resource's own notes. */
  const common = (action: CrudAction, codes: number[], badRequest: ErrorExample = 'Invalid id') => {
    const policy = policyOf(action);
    const note = notes[action];
    // Without an :id in the route, the only thing that can be missing is the parent
    const missing = parent && (action === 'list' || action === 'create') ? parent.name : label;
    return {
      tags: [tag],
      description: [note?.description, accessNote(policy)].filter(Boolean).join(' '),
      security: policy === 'public' ? undefined : security,
      errors: errorResponses(
        [
          ...codes,
          ...accessErrors(policy),
          ...(parentParams.length ? [404] : []),
          ...Object.keys(note?.errors ?? {}).map(Number),
        ],
        {
          400: badRequest,
          404: `${missing} not found`,
          ...note?.errors,
        },
      ),
    };
  };

  if (actions.has('list')) {
    const { errors, ...rest } = common('list', [400], '"page" must be a positive integer');
    registry.registerPath({
      ...rest,
      method: 'get',
      path: base,
      summary: parent
        ? `List the ${resourceName}s of one ${parent.field}`
        : `List ${resourceName}s`,
      request: {
        params: parentParamsSchema,
        query: listQuerySchema(options as CrudOptions<unknown>),
      },
      responses: {
        200: {
          description: 'A page of results',
          content: json(
            z.object({
              data: z.array(entity),
              meta: z.object({
                total: z.number().int().openapi({ example: 1 }),
                page: z.number().int().openapi({ example: 1 }),
                limit: z.number().int().openapi({ example: 20 }),
                totalPages: z.number().int().openapi({ example: 1 }),
              }),
            }),
          ),
        },
        ...errors,
      },
    });
  }

  if (actions.has('create') && options.schemas.create) {
    const { errors, ...rest } = common('create', BODY_ERRORS, invalidBody);
    registry.registerPath({
      ...rest,
      method: 'post',
      path: base,
      summary: `Create a ${resourceName}`,
      request: {
        params: parentParamsSchema,
        body: { required: true, content: json(options.schemas.create) },
      },
      responses: { 201: { description: 'Created', content: item }, ...errors },
    });
  }

  if (actions.has('get')) {
    const { errors, ...rest } = common('get', [400, 404]);
    registry.registerPath({
      ...rest,
      method: 'get',
      path: itemPath,
      summary: `Get a ${resourceName} by id`,
      request: { params: itemParams },
      responses: { 200: { description: 'Found', content: item }, ...errors },
    });
  }

  if (actions.has('update') && options.schemas.update) {
    const { errors, ...rest } = common('update', [...BODY_ERRORS, 404], invalidBody);
    registry.registerPath({
      ...rest,
      method: 'patch',
      path: itemPath,
      summary: `Update a ${resourceName}`,
      request: {
        params: itemParams,
        body: { required: true, content: json(options.schemas.update) },
      },
      responses: { 200: { description: 'Updated', content: item }, ...errors },
    });
  }

  if (actions.has('remove')) {
    const { errors, ...rest } = common('remove', [400, 404]);
    registry.registerPath({
      ...rest,
      method: 'delete',
      path: itemPath,
      summary: `Delete a ${resourceName}`,
      request: { params: itemParams },
      responses: { 204: { description: 'Deleted' }, ...errors },
    });
  }
}
