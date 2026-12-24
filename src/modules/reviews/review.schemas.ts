import { z } from '../../core/docs/openapi';
import { MAX_RATING, MIN_RATING } from './review.model';

export const createReviewSchema = z
  .object({
    rating: z.number().int().min(MIN_RATING).max(MAX_RATING).openapi({ example: 8 }),
    text: z.string().trim().max(2000).optional().openapi({ example: 'Mind-bending and stylish.' }),
  })
  .openapi('CreateReview');

export const updateReviewSchema = createReviewSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .openapi('UpdateReview');

export const ReviewEntity = z
  .object({
    id: z.string(),
    movie: z.string(),
    user: z
      .object({ id: z.string(), username: z.string().openapi({ example: 'moviefan' }) })
      .nullable()
      .openapi({ description: 'Who wrote it, or null if that account no longer exists' }),
    rating: z.number(),
    text: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('Review');
