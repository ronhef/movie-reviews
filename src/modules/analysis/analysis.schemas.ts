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

/** The final result, after `finishAnalysis` checked the quotes and compared with the rating. */
export type Analysis = RawAnalysis & { mismatch: boolean };
