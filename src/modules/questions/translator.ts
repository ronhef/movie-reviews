import type { LlmClient } from '../../core/llm/LlmClient';
import { toEnglishPrompt, toHebrewPrompt } from './prompts';

/** So that a database with a lot of movies does not fill the context of the model. */
const MAX_TITLES_CHARS = 8000;

export const isHebrew = (text: string) => /\p{Script=Hebrew}/u.test(text);

/** The titles help the model to recognize a movie by its Hebrew name. */
export function toEnglish(llm: LlmClient, question: string, titles: string[]) {
  const movies = titles.join('\n').slice(0, MAX_TITLES_CHARS);
  return translate(llm, toEnglishPrompt, `Movies:\n${movies}\n\nQuestion: ${question}`);
}

export const toHebrew = (llm: LlmClient, text: string) =>
  translate(llm, toHebrewPrompt, `Text: ${text}`);

/** Without a JSON schema: with one, the model sometimes repeated itself or stopped too early. */
async function translate(llm: LlmClient, system: string, user: string): Promise<string> {
  const translation = (await llm.complete({ system, user, temperature: 0 })).text.trim();
  if (!translation) throw new Error('The model gave an empty translation');
  return translation;
}
