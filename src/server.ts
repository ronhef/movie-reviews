import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { createApp } from './app';
import { createContainer } from './container';
import { createShutdown } from './shutdown';

async function main() {
  await connectDB(env.MONGO_URI);
  const container = createContainer();
  const server = createApp({ container }).listen(env.PORT, (err) => {
    if (err) {
      console.error('Failed to start:', err.message); // e.g. the port is already in use
      process.exit(1);
    }
    console.log(`API:     http://localhost:${env.PORT}/api`);
    console.log(`Swagger: http://localhost:${env.PORT}/api-docs`);
  });

  // In the background: the API does not wait for it
  container.services.analysis.startMissing().catch((err) => {
    console.error('Could not look for reviews without an analysis:', err);
  });
  container.services.movies.recalculateAllStats().catch((err) => {
    console.error('Could not update the movie summaries:', err);
  });

  const shutdown = createShutdown({ server, cleanup: disconnectDB });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
