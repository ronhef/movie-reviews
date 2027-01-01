import { z } from 'zod';
import type { LlmAnswer, LlmClient, LlmRequest } from './LlmClient';

/** Enough for the first call, which also loads the model into memory. */
const TIMEOUT_MS = 120_000;
/** The longest answer, in tokens, so that a model that repeats itself stops. */
const MAX_ANSWER_TOKENS = 1000;
/** Prompt and answer together. The same in every call: Ollama loads the model again to change it. */
const CONTEXT_TOKENS = 4096;

const responseSchema = z.object({
  message: z.object({ content: z.string() }),
  prompt_eval_count: z.number().default(0),
  eval_count: z.number().default(0),
});

/** The only code that knows about Ollama. See https://docs.ollama.com/api/chat */
export class OllamaClient implements LlmClient {
  constructor(
    private readonly url = 'http://localhost:11434',
    private readonly model = 'gemma3:4b',
  ) {}

  async complete({ system, user, schema, temperature }: LlmRequest): Promise<LlmAnswer> {
    const res = await fetch(new URL('/api/chat', this.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        format: schema,
        stream: false,
        options: { temperature, num_predict: MAX_ANSWER_TOKENS, num_ctx: CONTEXT_TOKENS },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Ollama answered ${res.status}: ${await res.text()}`);
    const body = responseSchema.parse(await res.json());
    return { text: body.message.content, tokens: body.prompt_eval_count + body.eval_count };
  }
}
