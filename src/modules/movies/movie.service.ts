import { BaseRepository } from '../../core/crud/BaseRepository';
import { BaseService, type RequestContext } from '../../core/crud/BaseService';
import { rejectDuplicate } from '../../core/errors/duplicateKey';
import type { MovieStats, ReviewRepository } from '../reviews/review.repository';
import type { UserRepository } from '../users/user.repository';
import { MovieModel, type IMovie } from './movie.model';

export const DUPLICATE_MESSAGE = 'A movie with this title and release year already exists';

export class MovieRepository extends BaseRepository<IMovie> {
  constructor() {
    super(MovieModel);
  }

  async allIds(): Promise<string[]> {
    return (await this.model.distinct('_id').exec()).map(String);
  }

  async allTitles(): Promise<string[]> {
    return this.model.distinct('title').exec();
  }

  /** Takes the next rating ticket, or returns null if the movie doesn't exist. */
  async takeRatingTicket(movieId: string): Promise<number | null> {
    const movie = await this.model
      .findByIdAndUpdate(
        movieId,
        { $inc: { ratingTicket: 1 } },
        { returnDocument: 'after', timestamps: false },
      )
      .select('+ratingTicket')
      .exec();
    return movie?.ratingTicket ?? null;
  }

  /**
   * Saves the stats, unless a newer ticket was taken in the meantime.
   * `updatedAt` stays the same, because nobody edited the movie.
   */
  async saveStats(movieId: string, ratingTicket: number, stats: MovieStats): Promise<void> {
    await this.model.updateOne({ _id: movieId, ratingTicket }, stats, { timestamps: false }).exec();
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
   * Recomputes avgRating, reviewsCount and aspects from the reviews collection. Call it after the
   * change to a review or its analysis is saved. Returns false if the movie doesn't exist.
   *
   * Changes that arrive together are safe: each takes a ticket before reading the reviews, and
   * only the holder of the newest ticket saves. That one read last, so it saw every change.
   */
  async recalculateStats(movieId: string): Promise<boolean> {
    const ticket = await this.movies.takeRatingTicket(movieId);
    if (ticket === null) return false;
    await this.movies.saveStats(movieId, ticket, await this.reviews.statsForMovie(movieId));
    return true;
  }

  /**
   * Called when the server starts: it covers analyses from before the summary existed, and a
   * server that stopped between a change to a review and the update of its movie.
   */
  async recalculateAllStats(): Promise<void> {
    for (const movieId of await this.movies.allIds()) {
      try {
        await this.recalculateStats(movieId);
      } catch (err) {
        console.error(`Could not update the stats of movie ${movieId}:`, err); // go on to the next
      }
    }
  }
}
