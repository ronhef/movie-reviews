import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { OllamaClient } from '../../src/core/llm/OllamaClient';

// A small local server instead of Ollama. Each test decides how it answers.
let reply: { status: number; body: string } | null;
let received: { path?: string; body: unknown };
let server: Server;
let client: OllamaClient;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received = { path: req.url, body: JSON.parse(body) };
      if (reply) res.writeHead(reply.status).end(reply.body); // null: never answers
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  client = new OllamaClient(urlOf(server), 'test-model');
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const urlOf = (s: Server) => `http://localhost:${(s.address() as AddressInfo).port}`;
const request = {
  system: 'instructions',
  user: 'text',
  schema: { type: 'object' },
  temperature: 0,
};

it('sends the request and returns the text with all the tokens', async () => {
  const answer = { message: { content: '{"a":1}' }, prompt_eval_count: 500, eval_count: 90 };
  reply = { status: 200, body: JSON.stringify(answer) };

  expect(await client.complete(request)).toEqual({ text: '{"a":1}', tokens: 590 });

  expect(received).toEqual({
    path: '/api/chat',
    body: {
      model: 'test-model',
      messages: [
        { role: 'system', content: 'instructions' },
        { role: 'user', content: 'text' },
      ],
      format: { type: 'object' },
      stream: false,
      options: { temperature: 0, num_predict: 1000, num_ctx: 4096 },
    },
  });
});

it('asks for plain text when there is no schema', async () => {
  reply = { status: 200, body: JSON.stringify({ message: { content: 'Hello' } }) };
  const { system, user, temperature } = request;
  expect((await client.complete({ system, user, temperature })).text).toBe('Hello');
  expect(received.body).not.toHaveProperty('format');
});

it('fails with the message of Ollama, e.g. when the model was not downloaded', async () => {
  reply = { status: 404, body: '{"error":"model not found"}' };
  await expect(client.complete(request)).rejects.toThrow(/404.*model not found/);
});

it('fails when the response is not what Ollama sends', async () => {
  reply = { status: 200, body: '{"hello":"world"}' };
  await expect(client.complete(request)).rejects.toThrow('message');
});

it('fails when nothing listens at the address', async () => {
  const closed = createServer();
  await new Promise<void>((resolve) => closed.listen(0, resolve));
  const url = urlOf(closed);
  await new Promise((resolve) => closed.close(resolve));

  await expect(new OllamaClient(url).complete(request)).rejects.toThrow('fetch failed');
});

it('gives up after 120 seconds', async () => {
  reply = null;
  const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(50));

  await expect(client.complete(request)).rejects.toThrow('timeout');

  expect(timeout).toHaveBeenCalledWith(120_000);
});
