import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { createApp } from './app';
import { createShutdown } from './shutdown';

async function main() {
  await connectDB(env.MONGO_URI);
  const server = createApp().listen(env.PORT, (err) => {
    if (err) {
      console.error('Failed to start:', err.message); // e.g. the port is already in use
      process.exit(1);
    }
    console.log(`API:     http://localhost:${env.PORT}/api`);
    console.log(`Swagger: http://localhost:${env.PORT}/api-docs`);
  });

  const shutdown = createShutdown({ server, cleanup: disconnectDB });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
