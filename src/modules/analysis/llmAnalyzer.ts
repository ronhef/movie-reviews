import type { LlmClient } from '../../core/llm/LlmClient';
import { rawAnalysisSchema, type RawAnalysis } from './analysis.schemas';
import type { ReviewAnalyzer } from './analyzer';
import { analysisJsonSchema } from './prompts';

const TEMPERATURE = 0;
/** At the same temperature, the second answer would be nearly the same as the first. */
const RETRY_TEMPERATURE = 0.3;

/** Asks a model to analyze the review in one call. The versions differ only in the prompt. */
export class LlmAnalyzer implements ReviewAnalyzer {
  constructor(
    private readonly llm: LlmClient,
    private readonly prompt: string,
  ) {}

  /** Tries once more when there is no answer or the answer is not valid, and then throws. */
  async analyze(text: string): Promise<RawAnalysis> {
    try {
      return await this.ask(text, TEMPERATURE);
    } catch (err) {
      console.warn('The model gave no valid answer, trying once more:', err);
      return this.ask(text, RETRY_TEMPERATURE);
    }
  }

  private async ask(text: string, temperature: number): Promise<RawAnalysis> {
    const answer = await this.llm.complete({
      system: this.prompt,
      user: `Review:\n${text}`,
      schema: analysisJsonSchema,
      temperature,
    });
    return rawAnalysisSchema.parse(JSON.parse(answer.text));
  }
}
