import { z } from 'zod';
import { completeJson, completeText } from '../../src/core/llm/completeJson';
import type { LlmAnswer, LlmRequest } from '../../src/core/llm/LlmClient';

const complete = vi.fn<(request: LlmRequest) => Promise<LlmAnswer>>();
const schema = z.object({ year: z.number() });
const ask = () => completeJson({ complete }, { system: 'instructions', user: 'text' }, schema);
const answer = (text: string): LlmAnswer => ({ text, tokens: 10 });

beforeEach(() => {
  complete.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('sends the prompt with the schema, and returns the checked answer', async () => {
  complete.mockResolvedValueOnce(answer('{"year":1999}'));

  expect(await ask()).toEqual({ year: 1999 });

  expect(complete.mock.calls).toEqual([
    [{ system: 'instructions', user: 'text', schema: z.toJSONSchema(schema), temperature: 0 }],
  ]);
});

it.each([
  ['broken JSON', '{"year":'],
  ['an answer that does not follow the schema', '{"year":"last year"}'],
])('tries again at a higher temperature after %s', async (_name, text) => {
  complete.mockResolvedValueOnce(answer(text)).mockResolvedValueOnce(answer('{"year":1999}'));

  expect(await ask()).toEqual({ year: 1999 });

  expect(complete.mock.calls.map(([request]) => request.temperature)).toEqual([0, 0.3]);
});

it('asks for plain text without a schema, checks it, and tries once more', async () => {
  complete.mockResolvedValueOnce(answer('  ')).mockResolvedValueOnce(answer(' Hello\n'));
  const text = z.string().trim().min(1);

  expect(await completeText({ complete }, { system: 's', user: 'u' }, text)).toBe('Hello');

  expect(complete.mock.calls).toEqual([
    [{ system: 's', user: 'u', temperature: 0 }],
    [{ system: 's', user: 'u', temperature: 0.3 }],
  ]);
});

it('throws after two failures', async () => {
  complete.mockRejectedValue(new Error('model is down'));
  await expect(ask()).rejects.toThrow('model is down');
  expect(complete).toHaveBeenCalledTimes(2);
});
