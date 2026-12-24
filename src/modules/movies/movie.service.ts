import { BaseRepository } from '../../core/crud/BaseRepository';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import { AppError } from '../../core/errors/AppError';
import type { ReviewRepository } from '../reviews/review.repository';
import { MovieModel, type IMovie } from './movie.model';

export class MovieRepository extends BaseRepository<IMovie> {
  constructor() {
    super(MovieModel);
  }
}

/**
 * Gives the unique index error a clear message. Relying on the index, rather than checking
 * first, also catches two identical requests that arrive together.
 */
async function rejectDuplicate<R>(save: Promise<R>): Promise<R> {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: unknown }).code === 11000) {
      throw AppError.conflict('A movie with this title and release year already exists');
    }
    throw err;
  }
}

export class MovieService extends BaseService<IMovie> {
  constructor(
    repo: MovieRepository,
    private readonly reviews: ReviewRepository,
  ) {
    super(repo, { resourceName: 'Movie', ownerField: 'createdBy' });
  }

  override create(data: Record<string, unknown>, ctx: RequestContext = {}) {
    return rejectDuplicate(super.create(data, ctx));
  }

  override update(id: string, data: Record<string, unknown>, ctx: RequestContext = {}) {
    return rejectDuplicate(super.update(id, data, ctx));
  }

  /** Deleting a movie deletes its reviews too. */
  override async remove(id: string, ctx: RequestContext = {}) {
    const movie = await super.remove(id, ctx);
    await this.reviews.deleteMany({ movie: movie._id });
    return movie;
  }

  /** Recomputes avgRating / reviewsCount from the reviews collection. */
  async recalculateStats(movieId: string): Promise<void> {
    const { avgRating, reviewsCount } = await this.reviews.statsForMovie(movieId);
    await this.repo.updateById(movieId, { avgRating, reviewsCount });
  }
}
