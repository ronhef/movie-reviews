import { rawAnalysisSchema } from '../../src/modules/analysis/analysis.schemas';
import { finishAnalysis } from '../../src/modules/analysis/finishAnalysis';
import { RulesAnalyzer } from '../../src/modules/analysis/rulesAnalyzer';

const analyze = (text: string) => new RulesAnalyzer().analyze(text);
const notMentioned = { sentiment: 'not_mentioned', quote: '' };

describe('RulesAnalyzer aspects', () => {
  it.each([
    ['acting', 'The cast is wonderful.', 'positive'],
    ['plot', 'The story is boring.', 'negative'],
    ['directing', 'The director did a terrible job.', 'negative'],
    ['cinematography', 'The camera work is stunning.', 'positive'],
    ['music', 'I loved the soundtrack.', 'positive'],
  ] as const)('finds %s in "%s"', async (aspect, text, sentiment) => {
    const { aspects } = await analyze(text);

    expect(aspects[aspect]).toEqual({ sentiment, quote: text });
    expect(Object.values(aspects).filter((a) => a.sentiment !== 'not_mentioned')).toHaveLength(1);
  });

  it('separates two opinions joined by "but"', async () => {
    const { aspects } = await analyze('The acting is great, but the plot is boring.');

    expect(aspects.acting).toEqual({ sentiment: 'positive', quote: 'The acting is great' });
    expect(aspects.plot).toEqual({ sentiment: 'negative', quote: 'but the plot is boring.' });
  });

  it('is mixed when the same aspect is praised and criticized', async () => {
    const { aspects } = await analyze('The plot starts great. Later the plot is a mess.');

    expect(aspects.plot).toEqual({ sentiment: 'mixed', quote: 'The plot starts great.' });
  });

  it('does not count an aspect that is named without an opinion', async () => {
    const { aspects } = await analyze('The plot follows two brothers. A great evening!');

    expect(aspects.plot).toEqual(notMentioned);
  });

  it.each(['My score: 2/10, terrible film.', 'Give it a shot, great fun.'])(
    'does not treat an everyday word as an aspect: "%s"',
    async (text) => {
      const { aspects } = await analyze(text);

      expect(Object.values(aspects)).toEqual(Array(5).fill(notMentioned));
    },
  );

  it('matches whole words only', async () => {
    const result = await analyze('The actor wears a badge.');

    expect(result.aspects.acting).toEqual(notMentioned);
    expect(result.overall).toBe('neutral');
  });
});

describe('RulesAnalyzer overall sentiment', () => {
  it.each([
    ['A GREAT film.', 'positive'],
    ['What a waste of time.', 'negative'],
    ['Great start, awful finish.', 'mixed'],
    ['I watched it on Sunday.', 'neutral'],
    ['', 'neutral'],
  ])('reads "%s" as %s', async (text, overall) => {
    expect((await analyze(text)).overall).toBe(overall);
  });
});

describe('RulesAnalyzer spoiler', () => {
  it('names the phrase it found', async () => {
    const { spoiler } = await analyze('It turns out the doctor was dead all along.');

    expect(spoiler).toEqual({
      isSpoiler: true,
      reason: 'The review contains the phrase "turns out".',
    });
  });

  it('finds a phrase that is broken over two lines', async () => {
    expect((await analyze('It turns\nout he lied.')).spoiler.isSpoiler).toBe(true);
  });

  it.each(['The hero returns out of nowhere.', 'Fans will begin the end credits early.'])(
    'does not find a phrase inside other words: "%s"',
    async (text) => {
      expect((await analyze(text)).spoiler.isSpoiler).toBe(false);
    },
  );

  it('has no reason when there is no spoiler', async () => {
    expect((await analyze('Lovely film.')).spoiler).toEqual({ isSpoiler: false, reason: '' });
  });
});

it('returns a valid analysis whose quotes all pass the quote check', async () => {
  const text =
    'The acting is great, but the plot is boring.\nI loved the music!  Awful camera work';
  const raw = await analyze(text);

  expect(rawAnalysisSchema.parse(raw)).toEqual(raw);
  expect(finishAnalysis(raw, text, 6).aspects).toEqual(raw.aspects);
});
