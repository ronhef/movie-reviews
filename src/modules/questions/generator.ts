import { completeJson } from '../../core/llm/completeJson';
import type { LlmClient } from '../../core/llm/LlmClient';
import { z } from 'zod';
import { promptWithoutSources, promptWithSources } from './prompts';
import type { Passage } from './retriever';

/** About 2000 tokens. */
const MAX_CONTEXT_CHARS = 2000 * 4;

/** hasAnswer comes first: when it was last, the model decided to answer and then invented. */
const modelAnswerSchema = z.object({
  hasAnswer: z.boolean(),
  answer: z.string(),
  sources: z.array(z.int()),
});

export interface Source {
  movieId: string;
  reviewId?: string;
}

export interface Answer {
  answer: string;
  sources: Source[];
}

/** Writes the answer from what the search found. Knows nothing about how it was found. */
export class Generator {
  constructor(private readonly llm: LlmClient) {}

  /**
   * Returns null when there is no answer. `passages` is null when there was no search:
   * the model then answers from what it knows, and there are no sources.
   */
  async answer(question: string, passages: Passage[] | null): Promise<Answer | null> {
    const lines = numberedLines(passages ?? []);
    const { hasAnswer, answer, sources } = await completeJson(
      this.llm,
      passages
        ? {
            system: promptWithSources,
            user: `Sources:\n${lines.join('\n')}\n\nQuestion: ${question}`,
          }
        : { system: promptWithoutSources, user: `Question: ${question}` },
      modelAnswerSchema,
    );
    // The model writes these numbers inside the answer too, where they mean nothing to the user
    const text = answer.replace(/\s*\[[\d,\s]+\]/g, '').trim();
    if (!hasAnswer || !text) return null;
    if (!passages) return { answer: text, sources: [] };

    // Only the passages the model saw: any other number is invented
    const used = passages.slice(0, lines.length).filter((_, i) => sources.includes(i + 1));
    return used.length > 0 ? { answer: text, sources: uniqueSources(used) } : null;
  }
}

/** The best passages that fit the budget. One line each, so that a text cannot add a source. */
function numberedLines(passages: Passage[]): string[] {
  const lines: string[] = [];
  let length = 0;
  for (const { text } of passages) {
    const line = `[${lines.length + 1}] ${text.replace(/\s+/g, ' ')}`;
    length += line.length + 1;
    if (length > MAX_CONTEXT_CHARS) break;
    lines.push(line);
  }
  return lines;
}

/** Several passages can come from the same movie. */
function uniqueSources(passages: Passage[]): Source[] {
  const sources = passages.map(({ movieId, reviewId }) => ({ movieId, reviewId }));
  return [...new Map(sources.map((s) => [s.reviewId ?? s.movieId, s])).values()];
}
