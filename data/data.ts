import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { rawAnalysisSchema } from '../src/modules/analysis/analysis.schemas';
import { createMovieSchema } from '../src/modules/movies/movie.schemas';
import { createReviewSchema } from '../src/modules/reviews/review.schemas';

const FILE = join(__dirname, 'movies.json');

/** The same rules as in the API, and what the API fills in by itself. */
const movieDataSchema = createMovieSchema.extend({
  reviews: z.array(
    createReviewSchema.extend({
      text: z.string().min(1).max(2000),
      /** The username of the writer. */
      user: z.string().regex(/^[a-z0-9_]{2,50}$/),
      createdAt: z.iso.datetime(),
      /** Written by `npm run analyze-data`. */
      analysis: rawAnalysisSchema.optional(),
    }),
  ),
});

export type MovieData = z.infer<typeof movieDataSchema>;

export function readData(): MovieData[] {
  return z.array(movieDataSchema).parse(JSON.parse(readFileSync(FILE, 'utf8')));
}

export function writeData(movies: MovieData[]): void {
  writeFileSync(FILE, `${JSON.stringify(movies, null, 2)}\n`);
}
