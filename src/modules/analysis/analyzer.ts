import type { RawAnalysis } from './analysis.schemas';

/** All versions (rules, basic prompt, improved prompt) implement this. */
export interface ReviewAnalyzer {
  analyze(text: string): Promise<RawAnalysis>;
}
