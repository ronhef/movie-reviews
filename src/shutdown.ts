import type { Server } from 'node:http';

export interface ShutdownOptions {
  server: Server;
  /** Releases other resources (e.g. the DB) once every request has finished. */
  cleanup: () => Promise<void>;
  /** How long in-flight requests get to finish before the process exits anyway. */
  timeoutMs?: number;
  exit?: (code: number) => void;
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    // Stops accepting new connections; the callback runs once open requests are done.
    server.close((err) => (err ? reject(err) : resolve()));
    // Keep-alive connections with no request in progress would otherwise hold close() open.
    server.closeIdleConnections();
  });
}

/** Builds a signal handler that stops the server first, then runs cleanup, then exits. */
export function createShutdown({
  server,
  cleanup,
  timeoutMs = 10_000,
  exit = process.exit,
}: ShutdownOptions) {
  let shuttingDown = false;

  return async (signal: string): Promise<void> => {
    if (shuttingDown) return; // a second Ctrl+C while closing must not run this twice
    shuttingDown = true;
    console.warn(`${signal} received, shutting down...`);

    const force = setTimeout(() => {
      console.error('Shutdown timed out, forcing exit');
      exit(1);
    }, timeoutMs);
    force.unref();

    let code = 0;
    try {
      await closeServer(server);
      await cleanup();
    } catch (err) {
      console.error('Error during shutdown:', err);
      code = 1;
    }
    clearTimeout(force);
    exit(code);
  };
}
