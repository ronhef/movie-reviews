import { idExample, timestamp, z } from '../../core/docs/openapi';
import { aspectSummarySchema } from '../analysis/analysis.schemas';
import { FIRST_FILM_YEAR } from './movie.model';

const maxYear = () => new Date().getFullYear() + 5;
const names = z.array(z.string().trim().min(1).max(100)).max(100);

// Note: no .default() here, so the same fields can be reused for a partial PATCH.
export const createMovieSchema = z
  .object({
    title: z.string().trim().min(1).max(200).openapi({ example: 'The Matrix' }),
    releaseYear: z
      .number()
      .int()
      .min(FIRST_FILM_YEAR)
      .refine((y) => y <= maxYear(), { message: 'releaseYear is too far in the future' })
      .openapi({ example: 1999 }),
    genres: names.optional().openapi({ example: ['Action', 'Sci-Fi'] }),
    director: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .openapi({ example: 'Lana Wachowski, Lilly Wachowski' }),
    actors: names.optional().openapi({ example: ['Keanu Reeves', 'Carrie-Anne Moss'] }),
    description: z
      .string()
      .trim()
      .max(20000)
      .optional()
      .openapi({ example: 'A hacker learns the truth about reality.' }),
  })
  .openapi('CreateMovie');

export const updateMovieSchema = createMovieSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .openapi('UpdateMovie');

export const MovieEntity = z
  .object({
    id: z.string().openapi({ example: idExample }),
    title: z.string().openapi({ example: 'The Matrix' }),
    releaseYear: z.number().int().openapi({ example: 1999 }),
    genres: z.array(z.string()).openapi({ example: ['Action', 'Sci-Fi'] }),
    director: z.string().openapi({ example: 'Lana Wachowski, Lilly Wachowski' }),
    actors: z.array(z.string()).openapi({ example: ['Keanu Reeves', 'Carrie-Anne Moss'] }),
    description: z
      .string()
      .optional()
      .openapi({ example: 'A hacker learns the truth about reality.' }),
    createdBy: z.string().openapi({ example: idExample }),
    avgRating: z.number().openapi({ example: 8.5 }),
    reviewsCount: z.number().int().openapi({ example: 2 }),
    aspects: aspectSummarySchema.openapi({
      description:
        'How many reviews are positive, negative or mixed about each aspect. Counts only finished analyses.',
    }),
    createdAt: timestamp(),
    updatedAt: timestamp(),
  })
  .openapi('Movie');
