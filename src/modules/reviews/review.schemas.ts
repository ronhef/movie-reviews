import { idExample, timestamp, z } from '../../core/docs/openapi';
import { AnalysisEntity } from '../analysis/analysis.schemas';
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
    id: z.string().openapi({ example: idExample }),
    movie: z.string().openapi({ example: idExample }),
    user: z
      .object({
        id: z.string().openapi({ example: idExample }),
        username: z.string().openapi({ example: 'moviefan' }),
      })
      .nullable()
      .openapi({ description: 'Who wrote it, or null if that account no longer exists' }),
    rating: z.number().int().openapi({ example: 8 }),
    text: z.string().optional().openapi({ example: 'Mind-bending and stylish.' }),
    analysis: AnalysisEntity,
    createdAt: timestamp(),
    updatedAt: timestamp(),
  })
  .openapi('Review');
