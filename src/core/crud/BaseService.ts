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
  /** Fields that update() ignores, e.g. the parent reference. The owner field always is. */
  immutableFields?: string[];
  /** Checked before create(): a deleted user's token stays valid until it expires. */
  ownerExists?: (userId: string) => Promise<boolean>;
}

/** Per-request information the router passes to the service. */
export interface RequestContext {
  user?: AuthUser;
  /** Fixed filter from a parent route, e.g. { movie: '<movieId>' } on /movies/:movieId/reviews */
  scope?: Record<string, unknown>;
  /** Set when the route's access policy is 'owner' or 'ownerOnly'. */
  enforceOwnership?: boolean;
  /** Set when the policy is 'ownerOnly': admins are treated like anyone else. */
  ownerOnly?: boolean;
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
    if (this.options.ownerField && ctx.user) {
      if (this.options.ownerExists && !(await this.options.ownerExists(ctx.user.id))) {
        throw AppError.unauthorized('User no longer exists');
      }
      payload[this.options.ownerField] = ctx.user.id;
    }
    return this.repo.create(payload);
  }

  async update(
    id: string,
    data: Record<string, unknown>,
    ctx: RequestContext = {},
  ): Promise<HydratedDocument<T>> {
    const updated = await this.repo.updateOne(
      this.modifiableBy(id, ctx),
      this.withoutImmutable(data) as UpdateQuery<T>,
    );
    return updated ?? this.explainNoMatch(id, ctx);
  }

  async remove(id: string, ctx: RequestContext = {}): Promise<HydratedDocument<T>> {
    const removed = await this.repo.deleteOne(this.modifiableBy(id, ctx));
    return removed ?? this.explainNoMatch(id, ctx);
  }

  /**
   * Matches the document only if the caller may change it. The ownership rule is part of
   * the query, so a permitted change takes one database call and nothing can happen in between.
   */
  private modifiableBy(id: string, ctx: RequestContext): QueryFilter<T> {
    const filter: Record<string, unknown> = { _id: id, ...ctx.scope };
    if (ctx.enforceOwnership) {
      if (!ctx.user) throw AppError.unauthorized();
      if (ctx.ownerOnly || ctx.user.role !== 'admin') {
        // Without an owner field there is no owner, so nobody passes as one.
        if (!this.options.ownerField) throw AppError.forbidden();
        filter[this.options.ownerField] = ctx.user.id;
      }
    }
    return filter as QueryFilter<T>;
  }

  /** Nothing matched modifiableBy(): 404 if the document is missing, otherwise 403. */
  private async explainNoMatch(id: string, ctx: RequestContext): Promise<never> {
    await this.getById(id, ctx);
    throw AppError.forbidden();
  }

  private withoutImmutable(data: Record<string, unknown>): Record<string, unknown> {
    const blocked = new Set([this.options.ownerField, ...(this.options.immutableFields ?? [])]);
    return Object.fromEntries(Object.entries(data).filter(([field]) => !blocked.has(field)));
  }
}
