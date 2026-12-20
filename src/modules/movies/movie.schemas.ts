import { z } from '../../core/docs/openapi';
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
    description: z.string().trim().max(5000).optional(),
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
    id: z.string(),
    title: z.string(),
    releaseYear: z.number(),
    genres: z.array(z.string()),
    director: z.string(),
    actors: z.array(z.string()),
    description: z.string().optional(),
    createdBy: z.string(),
    avgRating: z.number(),
    reviewsCount: z.number(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('Movie');
