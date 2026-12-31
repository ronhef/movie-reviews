import { z } from 'zod';
import type { LlmClient } from './LlmClient';

const TEMPERATURE = 0;
/** At the same temperature, the second answer would be nearly the same as the first. */
const RETRY_TEMPERATURE = 0.3;

/**
 * Asks for an answer that follows the schema, and checks that it does.
 * Tries once more when there is no answer or the answer is not valid, and then throws.
 */
export async function completeJson<T>(
  llm: LlmClient,
  prompt: { system: string; user: string },
  schema: z.ZodType<T>,
): Promise<T> {
  const ask = async (temperature: number) => {
    const answer = await llm.complete({ ...prompt, schema: z.toJSONSchema(schema), temperature });
    return schema.parse(JSON.parse(answer.text));
  };
  try {
    return await ask(TEMPERATURE);
  } catch (err) {
    console.warn('The model gave no valid answer, trying once more:', err);
    return ask(RETRY_TEMPERATURE);
  }
}
