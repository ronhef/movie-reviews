import { dataset } from '../../evals/dataset';
import { parseEnv } from '../../src/config/env';
import { rawAnalysisSchema } from '../../src/modules/analysis/analysis.schemas';
import { checkQuotes } from '../../src/modules/analysis/finishAnalysis';
import { analyzers } from '../../src/modules/analysis/analyzers';
import { basicPrompt, examples, improvedPrompt } from '../../src/modules/analysis/prompts';

describe('the improved prompt', () => {
  it('is the basic prompt with additions, so that only they are compared', () => {
    expect(improvedPrompt.startsWith(basicPrompt)).toBe(true);
    for (const { review } of examples) expect(improvedPrompt).toContain(review);
  });

  it.each(examples)('has an example that follows our own rules: $review', (example) => {
    expect(rawAnalysisSchema.parse(example.analysis)).toEqual(example.analysis);
    expect(checkQuotes(example.analysis, example.review)).toEqual(example.analysis);
  });

  it('is what ANALYZER=llm-improved sends to the model', async () => {
    const answer = { text: JSON.stringify(examples[0].analysis), tokens: 10 };
    const complete = vi.fn().mockResolvedValue(answer);

    await analyzers[
      parseEnv({ MONGO_URI: 'x', JWT_SECRET: 'x', ANALYZER: 'llm-improved' }).ANALYZER
    ]({
      complete,
    }).analyze('Great acting');

    expect(complete).toHaveBeenCalledWith(expect.objectContaining({ system: improvedPrompt }));
  });

  it('does not use a review from the dataset', () => {
    for (const { text } of dataset) expect(improvedPrompt).not.toContain(text);
  });
});
