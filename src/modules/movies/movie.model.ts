import { Schema, model, type InferSchemaType } from 'mongoose';
import { toJSONOptions } from '../../core/db/toJSON';

export const FIRST_FILM_YEAR = 1888;

const count = { type: Number, default: 0 };
const counts = { positive: count, negative: count, mixed: count };

const movieSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    releaseYear: { type: Number, required: true, min: FIRST_FILM_YEAR },
    genres: { type: [String], default: [] },
    director: { type: String, required: true, trim: true, maxlength: 100 },
    actors: { type: [String], default: [] },
    description: { type: String, trim: true, maxlength: 20000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Kept in sync by MovieService.recalculateStats, whenever a review or its analysis changes.
    avgRating: { type: Number, default: 0 },
    reviewsCount: { type: Number, default: 0 },
    aspects: {
      acting: counts,
      plot: counts,
      directing: counts,
      cinematography: counts,
      music: counts,
    },
    // Internal: orders rating updates that happen together. See MovieService.recalculateStats.
    ratingTicket: { type: Number, select: false },
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

// One entry per film, so its reviews aren't split between copies. The year keeps remakes apart.
// Collation strength 2 ignores upper/lower case but not accents.
movieSchema.index(
  { title: 1, releaseYear: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);

export type IMovie = InferSchemaType<typeof movieSchema>;
export const MovieModel = model('Movie', movieSchema);
