import { BaseRepository } from '../../core/crud/BaseRepository';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import { rejectDuplicate } from '../../core/errors/duplicateKey';
import type { ReviewRepository } from '../reviews/review.repository';
import type { UserRepository } from '../users/user.repository';
import { MovieModel, type IMovie } from './movie.model';

export const DUPLICATE_MESSAGE = 'A movie with this title and release year already exists';

export class MovieRepository extends BaseRepository<IMovie> {
  constructor() {
    super(MovieModel);
  }

  /** Takes the next rating ticket, or returns null if the movie doesn't exist. */
  async takeRatingTicket(movieId: string): Promise<number | null> {
    const movie = await this.model
      .findByIdAndUpdate(movieId, { $inc: { ratingTicket: 1 } }, { returnDocument: 'after' })
      .select('+ratingTicket')
      .exec();
    return movie?.ratingTicket ?? null;
  }

  /** Saves the rating, unless a newer ticket was taken in the meantime. */
  async saveRating(
    movieId: string,
    ratingTicket: number,
    stats: { avgRating: number; reviewsCount: number },
  ): Promise<void> {
    await this.model.updateOne({ _id: movieId, ratingTicket }, stats).exec();
  }
}

export class MovieService extends BaseService<IMovie> {
  constructor(
    private readonly movies: MovieRepository,
    private readonly reviews: ReviewRepository,
    users: UserRepository,
  ) {
    super(movies, {
      resourceName: 'Movie',
      ownerField: 'createdBy',
      ownerExists: (id) => users.exists({ _id: id }),
    });
  }

  override create(data: Record<string, unknown>, ctx: RequestContext = {}) {
    return rejectDuplicate(super.create(data, ctx), DUPLICATE_MESSAGE);
  }

  override update(id: string, data: Record<string, unknown>, ctx: RequestContext = {}) {
    return rejectDuplicate(super.update(id, data, ctx), DUPLICATE_MESSAGE);
  }

  /** Only the year is stored, so a movie counts as released from the start of its release year. */
  isUnreleased(movieId: string): Promise<boolean> {
    return this.movies.exists({ _id: movieId, releaseYear: { $gt: new Date().getFullYear() } });
  }

  /** Deleting a movie deletes its reviews too. */
  override async remove(id: string, ctx: RequestContext = {}) {
    const movie = await super.remove(id, ctx);
    await this.reviews.deleteMany({ movie: movie._id });
    return movie;
  }

  /**
   * Recomputes avgRating / reviewsCount from the reviews collection. Call it after the review
   * change is saved. Returns false if the movie doesn't exist.
   *
   * Changes that arrive together are safe: each takes a ticket before reading the reviews, and
   * only the holder of the newest ticket saves. That one read last, so it saw every change.
   */
  async recalculateStats(movieId: string): Promise<boolean> {
    const ticket = await this.movies.takeRatingTicket(movieId);
    if (ticket === null) return false;
    await this.movies.saveRating(movieId, ticket, await this.reviews.statsForMovie(movieId));
    return true;
  }
}
