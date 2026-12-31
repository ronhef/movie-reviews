import { z } from 'zod';
import type { LlmClient, LlmRequest } from './LlmClient';

const TEMPERATURE = 0;
/** At the same temperature, the second answer would be nearly the same as the first. */
const RETRY_TEMPERATURE = 0.3;

type Prompt = Pick<LlmRequest, 'system' | 'user'>;

/** Asks for an answer that follows the schema, and checks that it does. */
export function completeJson<T>(llm: LlmClient, prompt: Prompt, schema: z.ZodType<T>): Promise<T> {
  const request = { ...prompt, schema: z.toJSONSchema(schema) };
  return completeChecked(llm, request, (text) => schema.parse(JSON.parse(text)));
}

/** Asks for plain text, and checks it with the schema. */
export function completeText(
  llm: LlmClient,
  prompt: Prompt,
  schema: z.ZodType<string>,
): Promise<string> {
  return completeChecked(llm, prompt, (text) => schema.parse(text));
}

/** Tries once more when there is no answer or the answer is not valid, and then throws. */
async function completeChecked<T>(
  llm: LlmClient,
  request: Omit<LlmRequest, 'temperature'>,
  parse: (text: string) => T,
): Promise<T> {
  const ask = async (temperature: number) =>
    parse((await llm.complete({ ...request, temperature })).text);
  try {
    return await ask(TEMPERATURE);
  } catch (err) {
    console.warn('The model gave no valid answer, trying once more:', err);
    return ask(RETRY_TEMPERATURE);
  }
}
