import type { Env } from '../../config/env';
import type { LlmClient } from '../../core/llm/LlmClient';
import type { ReviewAnalyzer } from './analyzer';
import { LlmAnalyzer } from './llmAnalyzer';
import { basicPrompt, improvedPrompt } from './prompts';
import { RulesAnalyzer } from './rulesAnalyzer';

/** The only place that knows which analyzers exist. Used by the container and by the evals. */
export const analyzers: Record<Env['ANALYZER'], (llm: LlmClient) => ReviewAnalyzer> = {
  rules: () => new RulesAnalyzer(),
  'llm-basic': (llm) => new LlmAnalyzer(llm, basicPrompt),
  'llm-improved': (llm) => new LlmAnalyzer(llm, improvedPrompt),
};
