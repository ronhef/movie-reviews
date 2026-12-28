import { Types } from 'mongoose';
import { BaseRepository } from '../../core/crud/BaseRepository';
import type { SavedAnalysis } from '../analysis/analysis.schemas';
import { ReviewModel, type IReview } from './review.model';

export class ReviewRepository extends BaseRepository<IReview> {
  constructor() {
    // Only the public name: no email or role
    super(ReviewModel, [{ path: 'user', select: 'username' }]);
  }

  async movieIdsReviewedBy(userId: string): Promise<string[]> {
    const ids = await this.model.distinct('movie', { user: userId }).exec();
    return ids.map(String);
  }

  async statsForMovie(movieId: string): Promise<{ avgRating: number; reviewsCount: number }> {
    const [stats] = await this.model.aggregate<{ avg: number; count: number }>([
      { $match: { movie: new Types.ObjectId(movieId) } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (!stats) return { avgRating: 0, reviewsCount: 0 };
    return { avgRating: Math.round(stats.avg * 10) / 10, reviewsCount: stats.count };
  }

  /** Reviews with text whose analysis is missing, still pending, or failed. */
  async idsWithoutAnalysis(): Promise<string[]> {
    const ids = await this.model
      .distinct('_id', { text: { $nin: [null, ''] }, 'analysis.status': { $ne: 'done' } })
      .exec();
    return ids.map(String);
  }

  /**
   * Saves the result only if the review still has the text and rating that were analyzed.
   * `updatedAt` stays the same, because the writer did not change anything.
   */
  async saveAnalysis(
    analyzed: { id: string; text: string; rating: number },
    analysis: SavedAnalysis,
  ): Promise<void> {
    const { id, text, rating } = analyzed;
    await this.model
      .updateOne({ _id: id, text, rating }, { analysis }, { timestamps: false })
      .exec();
  }
}
