/**
 * Fills the database with an admin, a regular user, a few movies and reviews.
 * Run: npm run seed   (WARNING: clears the users, movies and reviews collections)
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { connectDB, disconnectDB } from '../config/db';
import { createContainer } from '../container';
import { MovieModel } from '../modules/movies/movie.model';
import { ReviewModel } from '../modules/reviews/review.model';
import { UserModel } from '../modules/users/user.model';

async function seed() {
  await connectDB(env.MONGO_URI);
  await Promise.all([
    UserModel.deleteMany({}),
    MovieModel.deleteMany({}),
    ReviewModel.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('password123', 10);
  const [admin, user] = await UserModel.create([
    { username: 'admin', email: 'admin@example.com', passwordHash, role: 'admin' },
    { username: 'user', email: 'user@example.com', passwordHash, role: 'user' },
  ]);

  const [matrix, inception] = await MovieModel.create([
    {
      title: 'The Matrix',
      releaseYear: 1999,
      genres: ['Action', 'Sci-Fi'],
      director: 'The Wachowskis',
      actors: ['Keanu Reeves', 'Carrie-Anne Moss'],
      createdBy: admin._id,
    },
    {
      title: 'Inception',
      releaseYear: 2010,
      genres: ['Action', 'Sci-Fi'],
      director: 'Christopher Nolan',
      actors: ['Leonardo DiCaprio'],
      createdBy: admin._id,
    },
    {
      title: 'Spirited Away',
      releaseYear: 2001,
      genres: ['Animation', 'Fantasy'],
      director: 'Hayao Miyazaki',
      createdBy: admin._id,
    },
  ]);

  await ReviewModel.create([
    { movie: matrix._id, user: admin._id, rating: 9, text: 'A classic.' },
    { movie: matrix._id, user: user._id, rating: 8, text: 'Mind-bending and stylish.' },
    { movie: inception._id, user: user._id, rating: 7 },
  ]);
  const { movies } = createContainer().services;
  await Promise.all([matrix, inception].map((movie) => movies.recalculateStats(movie.id)));

  console.log(
    'Seeded. Log in as admin@example.com / user@example.com with password "password123".',
  );
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
