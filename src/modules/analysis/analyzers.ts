import type { Env } from '../../config/env';
import type { ReviewAnalyzer } from './analyzer';
import { RulesAnalyzer } from './rulesAnalyzer';

/** The only place that knows which analyzers exist. Used by the container and by the evals. */
export const analyzers: Record<Env['ANALYZER'], () => ReviewAnalyzer> = {
  rules: () => new RulesAnalyzer(),
};
