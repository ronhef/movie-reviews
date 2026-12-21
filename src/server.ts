import type { Server } from 'node:http';
import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { createApp } from './app';

/** How long in-flight requests get to finish before the process exits anyway. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    // Stops accepting new connections; the callback runs once open requests are done.
    server.close((err) => (err ? reject(err) : resolve()));
    // Keep-alive connections with no request in progress would otherwise hold close() open.
    server.closeIdleConnections();
  });
}

async function main() {
  await connectDB(env.MONGO_URI);
  const server = createApp().listen(env.PORT, () => {
    console.log(`API:     http://localhost:${env.PORT}/api`);
    console.log(`Swagger: http://localhost:${env.PORT}/api-docs`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals) => {
    if (shuttingDown) return; // a second Ctrl+C while closing must not run this twice
    shuttingDown = true;
    console.log(`${signal} received, shutting down...`);

    const force = setTimeout(() => {
      console.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    try {
      await closeServer(server);
      await disconnectDB();
      console.log('Shutdown complete');
      process.exit(0);
    } catch (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
