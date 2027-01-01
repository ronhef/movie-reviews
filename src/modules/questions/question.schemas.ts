import { idExample, z } from '../../core/docs/openapi';

export const askSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .openapi({ example: "What didn't people like about Inception?" }),
  })
  .openapi('AskQuestion');

export const AnswerEntity = z
  .object({
    hasAnswer: z
      .boolean()
      .openapi({ description: '`false`: there is not enough information to answer' }),
    answer: z
      .string()
      .openapi({ example: 'Some viewers were lost in the dream rules, and disliked the ending.' }),
    sources: z
      .array(
        z.object({
          movieId: z.string().openapi({ example: idExample }),
          reviewId: z.string().optional().openapi({
            example: idExample,
            description: 'Missing when the source is the movie itself',
          }),
        }),
      )
      .openapi({ description: 'What the answer is based on' }),
  })
  .openapi('Answer');
