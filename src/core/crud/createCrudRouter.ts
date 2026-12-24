import { Router, type RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { access, type AccessPolicy } from '../middlewares/auth';
import { validateBody, validateObjectIds } from '../middlewares/validate';
import { AppError } from '../errors/AppError';
import type { ListQueryConfig } from '../query/listQuery';
import { registerCrudDocs } from './crudDocs';
import { CrudController } from './CrudController';
import type { BaseService } from './BaseService';

export const CRUD_ACTIONS = ['list', 'get', 'create', 'update', 'remove'] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];

/** Nests a resource under another one, e.g. /movies/:movieId/reviews. */
export interface ParentScope {
  /** Route param holding the parent id, e.g. 'movieId'. */
  param: string;
  /** Field on the child document that references the parent, e.g. 'movie'. */
  field: string;
  /** Parent's display name for errors, e.g. 'Movie'. */
  name: string;
  exists: (id: string) => Promise<boolean>;
}

export interface ActionNote {
  description?: string;
  /** Example message per status code, e.g. { 409: 'You have already reviewed this movie' } */
  errors?: Record<number, string>;
}

export interface CrudOptions<T> {
  service: BaseService<T>;
  schemas: {
    /** Body schema for POST. Required if 'create' is exposed. */
    create?: ZodType;
    /** Body schema for PATCH. Required if 'update' is exposed. */
    update?: ZodType;
    /** Response shape, used only for Swagger. */
    entity?: ZodType;
  };
  list?: ListQueryConfig;
  /** Which endpoints to expose. Default: all five. */
  actions?: readonly CrudAction[];
  /** Access policy per action. Missing entries use DEFAULT_ACCESS. */
  access?: Partial<Record<CrudAction, AccessPolicy>>;
  parent?: ParentScope;
  docs?: {
    tag: string;
    resourceName: string;
    /** What Swagger can't work out by itself: extra explanation and resource-specific errors. */
    notes?: Partial<Record<CrudAction, ActionNote>>;
  };
}

export const DEFAULT_ACCESS: Record<CrudAction, AccessPolicy> = {
  list: 'public',
  get: 'public',
  create: 'authenticated',
  update: 'owner',
  remove: 'owner',
};

function parentScopeMiddleware(parent: ParentScope): RequestHandler[] {
  return [
    validateObjectIds(parent.param),
    async (req, res, next) => {
      const id = String(req.params[parent.param]);
      if (!(await parent.exists(id))) throw AppError.notFound(`${parent.name} not found`);
      res.locals.scope = { [parent.field]: id };
      next();
    },
  ];
}

/**
 * Builds a REST router for any resource:
 *   GET    /       list (filter, search, sort, paginate)
 *   GET    /:id    get one
 *   POST   /       create
 *   PATCH  /:id    partial update
 *   DELETE /:id    delete
 */
export function createCrudRouter<T>(options: CrudOptions<T>): Router {
  const router = Router({ mergeParams: true });
  const controller = new CrudController(options.service, options.list);
  const actions = new Set(options.actions ?? CRUD_ACTIONS);
  const policy = (a: CrudAction) => options.access?.[a] ?? DEFAULT_ACCESS[a];
  const id = validateObjectIds('id');

  if (options.parent) router.use(...parentScopeMiddleware(options.parent));

  if (actions.has('list')) router.get('/', ...access(policy('list')), controller.list);
  if (actions.has('get')) router.get('/:id', id, ...access(policy('get')), controller.get);
  if (actions.has('create')) {
    if (!options.schemas.create) throw new Error('createCrudRouter: schemas.create is required');
    router.post(
      '/',
      ...access(policy('create')),
      validateBody(options.schemas.create),
      controller.create,
    );
  }
  if (actions.has('update')) {
    if (!options.schemas.update) throw new Error('createCrudRouter: schemas.update is required');
    router.patch(
      '/:id',
      id,
      ...access(policy('update')),
      validateBody(options.schemas.update),
      controller.update,
    );
  }
  if (actions.has('remove'))
    router.delete('/:id', id, ...access(policy('remove')), controller.remove);

  return router;
}

/** Mounts a CRUD router on `parent` at `path` and documents it in Swagger. */
export function mountCrud<T>(parent: Router, path: string, options: CrudOptions<T>): void {
  parent.use(path, createCrudRouter(options));
  registerCrudDocs(path, options, (a) => options.access?.[a] ?? DEFAULT_ACCESS[a]);
}
