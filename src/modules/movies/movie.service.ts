import { BaseRepository } from '../../core/crud/BaseRepository';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import type { ReviewRepository } from '../reviews/review.repository';
import { MovieModel, type IMovie } from './movie.model';

export class MovieRepository extends BaseRepository<IMovie> {
  constructor() {
    super(MovieModel);
  }
}

export class MovieService extends BaseService<IMovie> {
  constructor(
    repo: MovieRepository,
    private readonly reviews: ReviewRepository,
  ) {
    super(repo, { resourceName: 'Movie', ownerField: 'createdBy' });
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
