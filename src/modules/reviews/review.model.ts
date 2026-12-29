import { Schema, model, type InferSchemaType } from 'mongoose';
import { toJSONOptions } from '../../core/db/toJSON';
import type { RawAnalysis } from '../analysis/analysis.schemas';
import { isMismatch } from '../analysis/finishAnalysis';

export const MIN_RATING = 1;
export const MAX_RATING = 10;

const aspect = { sentiment: String, quote: String };

// Written only by the server. The results are validated before they get here (analysis.schemas.ts).
const analysisSchema = new Schema(
  {
    status: { type: String, enum: ['pending', 'done', 'failed'], default: 'pending' },
    aspects: {
      acting: aspect,
      plot: aspect,
      directing: aspect,
      cinematography: aspect,
      music: aspect,
    },
    spoiler: { isSpoiler: Boolean, reason: String },
    overall: String,
  },
  { _id: false },
);

const json = toJSONOptions();

const reviewSchema = new Schema(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: {
      type: Number,
      required: true,
      min: MIN_RATING,
      max: MAX_RATING,
      validate: { validator: Number.isInteger, message: 'rating must be an integer' },
    },
    text: { type: String, trim: true, maxlength: 2000 },
    analysis: { type: analysisSchema, required: true, default: () => ({}) },
  },
  {
    timestamps: true,
    toJSON: {
      ...json,
      transform: (doc: unknown, ret: Record<string, unknown>) => {
        const analysis = ret.analysis as { status: string; overall?: string; mismatch?: boolean };
        // Without text there is nothing to analyze, so it will not stay "pending" forever.
        if (!ret.text) ret.analysis = { status: 'none' };
        // Not stored, so that it always follows the current rating
        else if (analysis.status === 'done') {
          analysis.mismatch = isMismatch(
            analysis.overall as RawAnalysis['overall'],
            ret.rating as number,
          );
        }
        return json.transform(doc, ret);
      },
    },
  },
);

// One review per user per movie.
reviewSchema.index({ movie: 1, user: 1 }, { unique: true });

export type IReview = InferSchemaType<typeof reviewSchema>;
export const ReviewModel = model('Review', reviewSchema);
