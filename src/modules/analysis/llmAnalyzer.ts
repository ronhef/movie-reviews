import { completeJson } from '../../core/llm/completeJson';
import type { LlmClient } from '../../core/llm/LlmClient';
import { rawAnalysisSchema, type RawAnalysis } from './analysis.schemas';
import type { ReviewAnalyzer } from './analyzer';

/** Asks a model to analyze the review in one call. The versions differ only in the prompt. */
export class LlmAnalyzer implements ReviewAnalyzer {
  constructor(
    private readonly llm: LlmClient,
    private readonly prompt: string,
  ) {}

  /** Throws when the model gives no valid answer. */
  analyze(text: string): Promise<RawAnalysis> {
    return completeJson(
      this.llm,
      { system: this.prompt, user: `Review:\n${text}` },
      rawAnalysisSchema,
    );
  }
}
