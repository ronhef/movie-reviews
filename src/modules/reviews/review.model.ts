import { Schema, model, type InferSchemaType } from 'mongoose';
import { toJSONOptions } from '../../core/db/toJSON';

export const MIN_RATING = 1;
export const MAX_RATING = 10;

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
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

// One review per user per movie.
reviewSchema.index({ movie: 1, user: 1 }, { unique: true });

export type IReview = InferSchemaType<typeof reviewSchema>;
export const ReviewModel = model('Review', reviewSchema);
