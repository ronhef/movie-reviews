import { AppError } from '../../core/errors/AppError';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import type { MovieService } from '../movies/movie.service';
import type { IReview } from './review.model';
import type { ReviewRepository } from './review.repository';

export class ReviewService extends BaseService<IReview> {
  constructor(
    private readonly reviews: ReviewRepository,
    private readonly movies: MovieService,
  ) {
    super(reviews, { resourceName: 'Review', ownerField: 'user', immutableFields: ['movie'] });
  }

  override async create(data: Record<string, unknown>, ctx: RequestContext = {}) {
    const movieId = String(ctx.scope?.movie);
    if (ctx.user && (await this.reviews.exists({ movie: movieId, user: ctx.user.id }))) {
      throw AppError.conflict('You have already reviewed this movie');
    }
    const review = await super.create(data, ctx);
    await this.movies.recalculateStats(movieId);
    return review;
  }

  override async update(id: string, data: Record<string, unknown>, ctx: RequestContext = {}) {
    const review = await super.update(id, data, ctx);
    await this.movies.recalculateStats(review.movie.toString());
    return review;
  }

  override async remove(id: string, ctx: RequestContext = {}) {
    const review = await super.remove(id, ctx);
    await this.movies.recalculateStats(review.movie.toString());
    return review;
  }
}
