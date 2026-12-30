import type { LlmAnswer, LlmRequest } from '../../src/core/llm/LlmClient';
import type { RawAnalysis } from '../../src/modules/analysis/analysis.schemas';
import { LlmAnalyzer } from '../../src/modules/analysis/llmAnalyzer';
import { analysisJsonSchema, basicPrompt } from '../../src/modules/analysis/prompts';

const complete = vi.fn<(request: LlmRequest) => Promise<LlmAnswer>>();
const analyzer = new LlmAnalyzer({ complete }, 'our instructions');

const notMentioned = { sentiment: 'not_mentioned', quote: '' } as const;
const analysis: RawAnalysis = {
  aspects: {
    acting: { sentiment: 'positive', quote: 'Great acting' },
    plot: notMentioned,
    directing: notMentioned,
    cinematography: notMentioned,
    music: notMentioned,
  },
  spoiler: { isSpoiler: false, reason: 'It does not tell what happens.' },
  overall: 'positive',
};
const answer = (text: string): LlmAnswer => ({ text, tokens: 10 });
const valid = answer(JSON.stringify(analysis));

beforeEach(() => {
  complete.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('returns a valid answer after one call', async () => {
  complete.mockResolvedValueOnce(valid);

  expect(await analyzer.analyze('Great acting')).toEqual(analysis);

  expect(complete.mock.calls).toEqual([
    [
      {
        system: 'our instructions',
        user: 'Review:\nGreat acting',
        schema: analysisJsonSchema,
        temperature: 0,
      },
    ],
  ]);
});

const withoutOverall = { aspects: analysis.aspects, spoiler: analysis.spoiler };
it.each([
  ['broken JSON', JSON.stringify(analysis).slice(0, 50)],
  ['a missing field', JSON.stringify(withoutOverall)],
  ['an unknown value', JSON.stringify({ ...analysis, overall: 'great' })],
])('tries again at a higher temperature after %s', async (_name, text) => {
  complete.mockResolvedValueOnce(answer(text)).mockResolvedValueOnce(valid);

  expect(await analyzer.analyze('Great acting')).toEqual(analysis);

  expect(complete.mock.calls.map(([request]) => request.temperature)).toEqual([0, 0.3]);
});

it('tries again when the model does not answer', async () => {
  complete.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(valid);
  expect(await analyzer.analyze('Great acting')).toEqual(analysis);
});

it('throws after two failures', async () => {
  complete.mockRejectedValue(new Error('model is down'));
  await expect(analyzer.analyze('Great acting')).rejects.toThrow('model is down');
  expect(complete).toHaveBeenCalledTimes(2);
});

it('the basic prompt includes the schema', () => {
  expect(basicPrompt).toContain(JSON.stringify(analysisJsonSchema));
});
