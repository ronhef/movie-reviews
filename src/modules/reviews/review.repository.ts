import { Types } from 'mongoose';
import { BaseRepository } from '../../core/crud/BaseRepository';
import {
  ASPECTS,
  type Aspect,
  type AspectSummary,
  type SavedAnalysis,
} from '../analysis/analysis.schemas';
import { ReviewModel, type IReview } from './review.model';

export interface MovieStats {
  avgRating: number;
  reviewsCount: number;
  aspects: AspectSummary;
}

/** Counts the reviews with this opinion. Without a finished analysis there is nothing to count. */
const countOf = (aspect: Aspect, sentiment: string) => ({
  $sum: { $cond: [{ $eq: [`$analysis.aspects.${aspect}.sentiment`, sentiment] }, 1, 0] },
});

export class ReviewRepository extends BaseRepository<IReview> {
  constructor() {
    // Only the public name: no email or role
    super(ReviewModel, [{ path: 'user', select: 'username' }]);
  }

  async movieIdsReviewedBy(userId: string): Promise<string[]> {
    const ids = await this.model.distinct('movie', { user: userId }).exec();
    return ids.map(String);
  }

  async reviewedMovieIds(): Promise<string[]> {
    return (await this.model.distinct('movie').exec()).map(String);
  }

  async statsForMovie(movieId: string): Promise<MovieStats> {
    // One counter for each pair, e.g. acting_positive
    const counters = ASPECTS.flatMap((aspect) =>
      ['positive', 'negative', 'mixed'].map((sentiment) => [
        `${aspect}_${sentiment}`,
        countOf(aspect, sentiment),
      ]),
    );
    const [stats] = await this.model.aggregate<Record<string, number>>([
      { $match: { movie: new Types.ObjectId(movieId) } },
      {
        $group: {
          _id: null,
          avg: { $avg: '$rating' },
          count: { $sum: 1 },
          ...Object.fromEntries(counters),
        },
      },
    ]);
    const summary = ASPECTS.map((aspect) => [
      aspect,
      {
        positive: stats?.[`${aspect}_positive`] ?? 0,
        negative: stats?.[`${aspect}_negative`] ?? 0,
        mixed: stats?.[`${aspect}_mixed`] ?? 0,
      },
    ]);
    return {
      avgRating: Math.round((stats?.avg ?? 0) * 10) / 10,
      reviewsCount: stats?.count ?? 0,
      aspects: Object.fromEntries(summary) as AspectSummary,
    };
  }

  /** Reviews with text whose analysis is missing, still pending, or failed. */
  async idsWithoutAnalysis(): Promise<string[]> {
    const ids = await this.model
      .distinct('_id', { text: { $nin: [null, ''] }, 'analysis.status': { $ne: 'done' } })
      .exec();
    return ids.map(String);
  }

  /**
   * Saves the result only if the review still has the text that was analyzed.
   * `updatedAt` stays the same, because the writer did not change anything.
   */
  async saveAnalysis(
    analyzed: { id: string; text: string },
    analysis: SavedAnalysis,
  ): Promise<void> {
    const { id, text } = analyzed;
    await this.model.updateOne({ _id: id, text }, { analysis }, { timestamps: false }).exec();
  }
}
