import { Schema, model, type InferSchemaType } from 'mongoose';
import { toJSONOptions } from '../../core/db/toJSON';

export const FIRST_FILM_YEAR = 1888;

const movieSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    releaseYear: { type: Number, required: true, min: FIRST_FILM_YEAR },
    genres: { type: [String], default: [] },
    director: { type: String, required: true, trim: true, maxlength: 100 },
    actors: { type: [String], default: [] },
    description: { type: String, trim: true, maxlength: 5000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Kept in sync by ReviewService whenever a review changes.
    avgRating: { type: Number, default: 0 },
    reviewsCount: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

export type IMovie = InferSchemaType<typeof movieSchema>;
export const MovieModel = model('Movie', movieSchema);
