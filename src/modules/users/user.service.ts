import type { HydratedDocument } from 'mongoose';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import { AppError } from '../../core/errors/AppError';
import type { MovieService } from '../movies/movie.service';
import type { ReviewRepository } from '../reviews/review.repository';
import type { IUser } from './user.model';
import type { UserRepository } from './user.repository';

export class UserService extends BaseService<IUser> {
  constructor(
    private readonly users: UserRepository,
    private readonly reviews: ReviewRepository,
    private readonly movies: MovieService,
  ) {
    super(users, { resourceName: 'User' });
  }

  /** An admin can't give up their own role, so the system always keeps an admin. */
  override async update(id: string, data: Record<string, unknown>, ctx: RequestContext = {}) {
    await this.assertStillAdmin(ctx);
    const user = await this.getById(id, ctx);
    if (user.id === ctx.user?.id && data.role !== undefined && data.role !== 'admin') {
      throw AppError.forbidden('You cannot remove your own admin role');
    }
    return super.update(id, data, ctx);
  }

  /** An admin deletes another user. */
  override async remove(id: string, ctx: RequestContext = {}) {
    await this.assertStillAdmin(ctx);
    const user = await this.getById(id, ctx);
    if (user.id === ctx.user?.id) throw AppError.forbidden('You cannot delete your own account');

    return this.removeWithReviews(user, ctx);
  }

  /**
   * A user deletes their own account. Admins can't, so the system always keeps one. The role
   * comes from the database, because the one in the token may be out of date.
   */
  async removeSelf(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) throw AppError.unauthorized('User no longer exists');
    if (user.role === 'admin') throw AppError.forbidden('Admins cannot delete their own account');
    return this.removeWithReviews(user);
  }

  /**
   * Deletes the user and their reviews, and updates the ratings of the reviewed movies.
   * Movies the user added stay, because they also hold other people's reviews.
   */
  private async removeWithReviews(user: HydratedDocument<IUser>, ctx: RequestContext = {}) {
    // The user goes last: if a step fails, the caller can simply send the request again.
    const movieIds = await this.reviews.movieIdsReviewedBy(user.id);
    await this.reviews.deleteMany({ user: user._id });
    await Promise.all(movieIds.map((movieId) => this.movies.recalculateStats(movieId)));
    return super.remove(user.id, ctx);
  }

  /**
   * The role in the token may be out of date. Without this check, an admin who was just
   * demoted could use the old token to demote the last remaining admin.
   */
  private async assertStillAdmin(ctx: RequestContext) {
    if (!ctx.user || !(await this.users.exists({ _id: ctx.user.id, role: 'admin' }))) {
      throw AppError.forbidden();
    }
  }
}
