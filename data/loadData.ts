import bcrypt from 'bcryptjs';
import { createContainer } from '../src/container';
import { MovieModel } from '../src/modules/movies/movie.model';
import { ReviewModel } from '../src/modules/reviews/review.model';
import { UserModel } from '../src/modules/users/user.model';
import type { MovieData } from './data';

const ADMIN = 'admin';

/** Loads the movies, their reviews and the writers. Only into an empty database. */
export async function loadData(movies: MovieData[]): Promise<void> {
  const existing = await Promise.all([
    UserModel.exists({}),
    MovieModel.exists({}),
    ReviewModel.exists({}),
  ]);
  if (existing.some(Boolean)) {
    throw new Error('The database is not empty, so nothing was loaded');
  }

  const passwordHash = await bcrypt.hash('password123', 10);
  const writers = movies.flatMap(({ reviews }) => reviews.map(({ user }) => user));
  const users = await UserModel.insertMany(
    [...new Set([ADMIN, ...writers])].map((username) => ({
      username,
      email: `${username}@example.com`,
      passwordHash,
      role: username === ADMIN ? 'admin' : 'user',
    })),
  );
  const idOf = new Map(users.map((user) => [user.username, user._id]));

  const savedMovies = await MovieModel.insertMany(
    movies.map(({ reviews: _reviews, ...movie }) => ({ ...movie, createdBy: idOf.get(ADMIN) })),
  );

  await ReviewModel.insertMany(
    movies.flatMap(({ reviews }, i) =>
      reviews.map(({ user, createdAt, analysis, ...review }) => ({
        ...review,
        movie: savedMovies[i]._id,
        user: idOf.get(user),
        createdAt: new Date(createdAt),
        updatedAt: new Date(createdAt),
        // Without an analysis the review stays "pending", and the server analyzes it
        ...(analysis && { analysis: { status: 'done', ...analysis } }),
      })),
    ),
  );

  await createContainer().services.movies.recalculateAllStats();
}
