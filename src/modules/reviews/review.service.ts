import { AppError } from '../../core/errors/AppError';
import { rejectDuplicate } from '../../core/errors/duplicateKey';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import type { AnalysisService } from '../analysis/analysisService';
import type { MovieService } from '../movies/movie.service';
import type { UserRepository } from '../users/user.repository';
import type { IReview } from './review.model';
import type { ReviewRepository } from './review.repository';

const DUPLICATE_MESSAGE = 'You have already reviewed this movie';

export class ReviewService extends BaseService<IReview> {
  constructor(
    private readonly reviews: ReviewRepository,
    private readonly movies: MovieService,
    users: UserRepository,
    private readonly analysis: AnalysisService,
  ) {
    super(reviews, {
      resourceName: 'Review',
      ownerField: 'user',
      immutableFields: ['movie'],
      ownerExists: (id) => users.exists({ _id: id }),
    });
  }

  override async create(data: Record<string, unknown>, ctx: RequestContext = {}) {
    const movieId = String(ctx.scope?.movie);
    if (await this.movies.isUnreleased(movieId)) {
      throw AppError.conflict('This movie has not been released yet');
    }
    if (ctx.user && (await this.reviews.exists({ movie: movieId, user: ctx.user.id }))) {
      throw AppError.conflict(DUPLICATE_MESSAGE);
    }
    const review = await rejectDuplicate(super.create(data, ctx), DUPLICATE_MESSAGE);
    if (!(await this.movies.recalculateStats(movieId))) {
      // The movie was deleted after the route checked that it exists
      await this.reviews.deleteMany({ _id: review._id });
      throw AppError.notFound('Movie not found');
    }
    this.analysis.start(review.id);
    return review;
  }

  override async update(id: string, data: Record<string, unknown>, ctx: RequestContext = {}) {
    // Only a new text needs a new analysis. Resetting it in the same write means an old result
    // never appears next to the new text.
    const reset = data.text === undefined ? {} : { analysis: { status: 'pending' } };
    const review = await super.update(id, { ...data, ...reset }, ctx);
    this.analysis.start(review.id); // does nothing if the analysis is already done
    await this.movies.recalculateStats(review.movie.toString());
    return review;
  }

  override async remove(id: string, ctx: RequestContext = {}) {
    const review = await super.remove(id, ctx);
    await this.movies.recalculateStats(review.movie.toString());
    return review;
  }
}
