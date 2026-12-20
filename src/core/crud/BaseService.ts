import type { HydratedDocument, QueryFilter, UpdateQuery } from 'mongoose';
import { AppError } from '../errors/AppError';
import type { AuthUser } from '../auth/types';
import type { ListQuery } from '../query/listQuery';
import type { BaseRepository, Page } from './BaseRepository';

export interface ServiceOptions {
  /** Human name used in error messages, e.g. "Movie" -> "Movie not found". */
  resourceName: string;
  /** Field that stores the creating user's id. Filled on create, checked for 'owner' access. */
  ownerField?: string;
}

/** Per-request information the router passes to the service. */
export interface RequestContext {
  user?: AuthUser;
  /** Fixed filter from a parent route, e.g. { movie: '<movieId>' } on /movies/:movieId/reviews */
  scope?: Record<string, unknown>;
  /** Set when the route's access policy is 'owner'. */
  enforceOwnership?: boolean;
}

/**
 * Generic business layer for a resource. Resource-specific rules go in a subclass
 * that overrides a method and calls super (see MovieService / ReviewService).
 */
export class BaseService<T> {
  constructor(
    protected readonly repo: BaseRepository<T>,
    protected readonly options: ServiceOptions,
  ) {}

  list(query: ListQuery, ctx: RequestContext = {}): Promise<Page<HydratedDocument<T>>> {
    return this.repo.findMany({ ...query, filter: { ...query.filter, ...ctx.scope } });
  }

  async getById(id: string, ctx: RequestContext = {}): Promise<HydratedDocument<T>> {
    const doc = await this.repo.findOne({ _id: id, ...ctx.scope } as QueryFilter<T>);
    if (!doc) throw AppError.notFound(`${this.options.resourceName} not found`);
    return doc;
  }

  async create(
    data: Record<string, unknown>,
    ctx: RequestContext = {},
  ): Promise<HydratedDocument<T>> {
    const payload: Record<string, unknown> = { ...data, ...ctx.scope };
    if (this.options.ownerField && ctx.user) payload[this.options.ownerField] = ctx.user.id;
    return this.repo.create(payload);
  }

  async update(
    id: string,
    data: Record<string, unknown>,
    ctx: RequestContext = {},
  ): Promise<HydratedDocument<T>> {
    const existing = await this.getById(id, ctx);
    this.assertCanModify(existing, ctx);
    const updated = await this.repo.updateById(id, data as UpdateQuery<T>);
    if (!updated) throw AppError.notFound(`${this.options.resourceName} not found`);
    return updated;
  }

  async remove(id: string, ctx: RequestContext = {}): Promise<HydratedDocument<T>> {
    const existing = await this.getById(id, ctx);
    this.assertCanModify(existing, ctx);
    await this.repo.deleteById(id);
    return existing;
  }

  /** Owner-or-admin rule, applied only when the route asked for it. */
  protected assertCanModify(doc: HydratedDocument<T>, ctx: RequestContext): void {
    if (!ctx.enforceOwnership) return;
    if (!ctx.user) throw AppError.unauthorized();
    if (ctx.user.role === 'admin') return;
    const field = this.options.ownerField;
    const ownerId = field ? doc.get(field)?.toString() : undefined;
    if (!ownerId || ownerId !== ctx.user.id) throw AppError.forbidden();
  }
}
