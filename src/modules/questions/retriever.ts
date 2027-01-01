import type { Env } from '../../config/env';

/** A text found by the search, and where it comes from. Without a review: from the movie itself. */
export interface Passage {
  movieId: string;
  reviewId?: string;
  text: string;
}

/** Finds what the database says about a question. All versions (A to E) implement this. */
export interface Retriever {
  /**
   * The passages, best first. Empty when nothing is close enough to the question,
   * and null when this version does not search at all.
   */
  search(question: string): Promise<Passage[] | null>;
}

/** Version A: no search, so the model answers from what it knows. */
class NoRetriever implements Retriever {
  async search() {
    return null;
  }
}

/** The only place that knows which versions exist. */
export const retrievers: Record<Env['RETRIEVER'], () => Retriever> = {
  none: () => new NoRetriever(),
};
