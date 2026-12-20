import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { createApp } from './app';

async function main() {
  await connectDB(env.MONGO_URI);
  const server = createApp().listen(env.PORT, () => {
    console.log(`API:     http://localhost:${env.PORT}/api`);
    console.log(`Swagger: http://localhost:${env.PORT}/api-docs`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
