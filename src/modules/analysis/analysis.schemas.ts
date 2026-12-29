import { z } from '../../core/docs/openapi';

const aspectSchema = z.object({
  sentiment: z.enum(['positive', 'negative', 'mixed', 'not_mentioned']),
  // Copied from the review. Empty when the aspect is not mentioned.
  quote: z.string(),
});

/** What every analyzer returns. It is also the schema the model has to follow. */
export const rawAnalysisSchema = z.object({
  aspects: z.object({
    acting: aspectSchema,
    plot: aspectSchema,
    directing: aspectSchema,
    cinematography: aspectSchema,
    music: aspectSchema,
  }),
  spoiler: z.object({
    isSpoiler: z.boolean(),
    reason: z.string(),
  }),
  overall: z.enum(['positive', 'negative', 'mixed', 'neutral']),
});

export type RawAnalysis = z.infer<typeof rawAnalysisSchema>;
export type Aspect = keyof RawAnalysis['aspects'];
export type AspectResult = z.infer<typeof aspectSchema>;
export const ASPECTS = Object.keys(rawAnalysisSchema.shape.aspects.shape) as Aspect[];

const countsSchema = z.object({
  positive: z.number().int().openapi({ example: 14 }),
  negative: z.number().int().openapi({ example: 3 }),
  mixed: z.number().int().openapi({ example: 1 }),
});

/** How many reviews of a movie have each opinion about each aspect. */
export const aspectSummarySchema = z.object({
  acting: countsSchema,
  plot: countsSchema,
  directing: countsSchema,
  cinematography: countsSchema,
  music: countsSchema,
});

export type AspectSummary = z.infer<typeof aspectSummarySchema>;

/** What the background analysis stores on a review. */
export type SavedAnalysis = { status: 'failed' } | ({ status: 'done' } & RawAnalysis);

/** What clients see on a review. Everything except the status appears only when it is `done`. */
export const AnalysisEntity = rawAnalysisSchema
  .partial()
  .extend({
    status: z.enum(['none', 'pending', 'done', 'failed']).openapi({
      description:
        '`none`: the review has no text. `pending`: not analyzed yet. `failed`: it could not be analyzed.',
    }),
    mismatch: z.boolean().optional().openapi({ description: 'The rating contradicts the text' }),
  })
  .openapi('Analysis');
