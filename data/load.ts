/**
 * Loads data/movies.json into the database in MONGO_URI.
 * Run: npm run load-data   (only into an empty database; it never deletes anything)
 */
import { env } from '../src/config/env';
import { connectDB, disconnectDB } from '../src/config/db';
import { readData } from './data';
import { loadData } from './loadData';

async function main() {
  const movies = readData(); // checks the whole file before anything is written
  await connectDB(env.MONGO_URI);
  await loadData(movies);
  const reviews = movies.reduce((sum, movie) => sum + movie.reviews.length, 0);
  console.log(`Loaded ${movies.length} movies and ${reviews} reviews.`);
  console.log('Log in as admin@example.com with password "password123".');
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
