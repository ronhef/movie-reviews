import { z } from 'zod';
import { rawAnalysisSchema } from '../src/modules/analysis/analysis.schemas';
import reviews from './dataset.json';

const { aspects, overall } = rawAnalysisSchema.shape;
const sentiment = aspects.shape.acting.shape.sentiment;

const labelledReviewSchema = z.object({
  id: z.number(),
  /** `improve`: for working on the prompt. `final`: only for the results in the report. */
  set: z.enum(['improve', 'final']),
  rating: z.number().int().min(1).max(10),
  text: z.string().min(1),
  /** The correct answers, decided by us. */
  labels: z.object({
    aspects: z.object({
      acting: sentiment,
      plot: sentiment,
      directing: sentiment,
      cinematography: sentiment,
      music: sentiment,
    }),
    spoiler: z.boolean(),
    overall,
  }),
});

export type LabelledReview = z.infer<typeof labelledReviewSchema>;

export const dataset = z.array(labelledReviewSchema).parse(reviews);
