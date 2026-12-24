import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createShutdown } from '../../src/shutdown';

/** Starts a real server whose requests stay open until finish() is called. */
async function startSlowServer() {
  let finish = () => {};
  let started = () => {};
  const requestStarted = new Promise<void>((resolve) => (started = resolve));
  const server = http.createServer((_req, res) => {
    finish = () => res.end('done');
    started();
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, url, requestStarted, finish: () => finish() };
}

describe('createShutdown', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets an in-flight request finish before cleaning up and exiting', async () => {
    const { server, url, requestStarted, finish } = await startSlowServer();
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const response = fetch(url);
    await requestStarted;

    const done = createShutdown({ server, cleanup, exit })('SIGTERM');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(cleanup).not.toHaveBeenCalled();

    finish();
    expect(await (await response).text()).toBe('done');
    await done;
    expect(cleanup).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('forces an exit when a request never finishes', async () => {
    const { server, url, requestStarted } = await startSlowServer();
    const exit = vi.fn();
    const response = fetch(url).catch(() => {});
    await requestStarted;

    const done = createShutdown({ server, cleanup: async () => {}, exit, timeoutMs: 50 })('SIGINT');
    // Generous limit: the default of one second can be too short on a busy machine
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1), { timeout: 10_000 });

    server.closeAllConnections();
    await Promise.all([done, response]);
  });

  it('runs once even if the signal arrives twice', async () => {
    const { server } = await startSlowServer();
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const exit = vi.fn();
    const shutdown = createShutdown({ server, cleanup, exit });
    await Promise.all([shutdown('SIGINT'), shutdown('SIGINT')]);
    expect(cleanup).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledOnce();
  });

  it('exits with 1 when cleanup fails', async () => {
    const { server } = await startSlowServer();
    const exit = vi.fn();
    const cleanup = vi.fn().mockRejectedValue(new Error('db'));
    await createShutdown({ server, cleanup, exit })('SIGTERM');
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });
});
