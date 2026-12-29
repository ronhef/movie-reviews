import type { MovieService } from '../movies/movie.service';
import type { ReviewRepository } from '../reviews/review.repository';
import type { SavedAnalysis } from './analysis.schemas';
import type { ReviewAnalyzer } from './analyzer';
import { checkQuotes } from './finishAnalysis';

/**
 * Analyzes reviews in the background, one at a time. The queue is only in memory: whatever is
 * lost when the server stops is found again by startMissing() on the next start.
 */
export class AnalysisService {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly reviews: ReviewRepository,
    private readonly movies: MovieService,
    private readonly analyzer: ReviewAnalyzer,
  ) {}

  /** Adds a review to the queue and returns immediately. */
  start(reviewId: string): void {
    this.queue = this.queue.then(() => this.run(reviewId));
  }

  /** Queues every review with text that has no finished analysis. Called when the server starts. */
  async startMissing(): Promise<void> {
    for (const id of await this.reviews.idsWithoutAnalysis()) this.start(id);
  }

  /** Resolves when everything queued so far is done, so that tests can wait for the result. */
  whenIdle(): Promise<void> {
    return this.queue;
  }

  /** Never throws: an error here would stop the whole queue. */
  private async run(reviewId: string): Promise<void> {
    try {
      const review = await this.reviews.findById(reviewId);
      // Deleted, edited to have no text, or already analyzed by an earlier item in the queue
      if (!review?.text || review.analysis.status === 'done') return;
      const { text } = review;
      const analysis = await this.analyze(reviewId, text);
      await this.reviews.saveAnalysis({ id: reviewId, text }, analysis);
      await this.movies.recalculateStats(review.movie.toString());
    } catch (err) {
      console.error(`Could not finish the analysis of review ${reviewId}:`, err);
    }
  }

  private async analyze(reviewId: string, text: string): Promise<SavedAnalysis> {
    try {
      const raw = await this.analyzer.analyze(text);
      return { status: 'done', ...checkQuotes(raw, text) };
    } catch (err) {
      console.error(`Analysis of review ${reviewId} failed:`, err);
      return { status: 'failed' };
    }
  }
}
