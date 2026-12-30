import { dataset, type LabelledReview } from '../../evals/dataset';
import { computeMetrics, listMistakes, type Run } from '../../evals/metrics';
import type { RawAnalysis } from '../../src/modules/analysis/analysis.schemas';

const TEXT = 'Great acting. The plot is boring.';
const notMentioned = { sentiment: 'not_mentioned', quote: '' } as const;
const goodActing = { sentiment: 'positive', quote: 'Great acting' } as const;
const badPlot = { sentiment: 'negative', quote: 'The plot is boring' } as const;

function review(labels: Partial<LabelledReview['labels']> = {}, rating = 6): LabelledReview {
  const aspects = {
    acting: 'positive',
    plot: 'negative',
    directing: 'not_mentioned',
    cinematography: 'not_mentioned',
    music: 'not_mentioned',
  } as const;
  return {
    id: 1,
    set: 'final',
    rating,
    text: TEXT,
    labels: { aspects, spoiler: false, overall: 'mixed', ...labels },
  };
}

/** A completely correct answer to `review()`, except for the given changes. */
function run(
  aspects: Partial<RawAnalysis['aspects']> = {},
  { isSpoiler = false, overall = 'mixed' as RawAnalysis['overall'], ms = 100, tokens = 0 } = {},
): Run {
  return {
    raw: {
      aspects: {
        acting: goodActing,
        plot: badPlot,
        directing: notMentioned,
        cinematography: notMentioned,
        music: notMentioned,
        ...aspects,
      },
      spoiler: { isSpoiler, reason: '' },
      overall,
    },
    ms,
    tokens,
  };
}

const failed: Run = { raw: null, ms: 100, tokens: 0 };

describe('computeMetrics', () => {
  it('gives full marks to correct answers', () => {
    expect(computeMetrics([{ review: review(), runs: [run(), run()] }])).toMatchObject({
      aspectAccuracy: 1,
      mentionedAspectAccuracy: 1,
      validAnswers: 1,
      realQuotes: 1,
      agreement: 1,
    });
  });

  it('counts the aspects, all of them and only the mentioned ones', () => {
    // Wrong: plot (mentioned) and music (not mentioned)
    const wrong = run({ plot: notMentioned, music: goodActing });

    const metrics = computeMetrics([{ review: review(), runs: [wrong] }]);

    expect(metrics.aspectAccuracy).toBe(3 / 5);
    expect(metrics.mentionedAspectAccuracy).toBe(1 / 2);
  });

  it('counts an invented quote, and treats its aspect as not mentioned', () => {
    const invented = run({ plot: { sentiment: 'negative', quote: 'A terrible story' } });

    const metrics = computeMetrics([{ review: review(), runs: [invented] }]);

    expect(metrics.realQuotes).toBe(1 / 2);
    expect(metrics.aspectAccuracy).toBe(4 / 5);
  });

  it('computes precision and recall for spoilers', () => {
    const yes = run({}, { isSpoiler: true });
    // Marked: 2 of the 3 spoilers, and one review that is not a spoiler
    const metrics = computeMetrics([
      { review: review({ spoiler: true }), runs: [yes] },
      { review: review({ spoiler: true }), runs: [yes] },
      { review: review({ spoiler: true }), runs: [run()] },
      { review: review(), runs: [yes] },
      { review: review(), runs: [run()] },
    ]);

    expect(metrics.spoilerPrecision).toBe(2 / 3);
    expect(metrics.spoilerRecall).toBe(2 / 3);
  });

  it('computes the mismatch from the overall sentiment and the rating', () => {
    const negative = run({}, { overall: 'negative' });
    const metrics = computeMetrics([
      { review: review({ overall: 'negative' }, 8), runs: [negative] }, // found
      { review: review({ overall: 'negative' }, 8), runs: [run()] }, // missed
      { review: review({ overall: 'mixed' }, 8), runs: [negative] }, // false alarm
      { review: review({ overall: 'negative' }, 2), runs: [negative] }, // no mismatch
    ]);

    expect(metrics.mismatchPrecision).toBe(1 / 2);
    expect(metrics.mismatchRecall).toBe(1 / 2);
  });

  it('counts a failed run as wrong', () => {
    const metrics = computeMetrics([{ review: review({ spoiler: true }), runs: [run(), failed] }]);

    expect(metrics).toMatchObject({
      validAnswers: 1 / 2,
      aspectAccuracy: 1 / 2,
      spoilerRecall: 0,
      realQuotes: 1,
      agreement: 0,
    });
  });

  it('has no value for a metric without data', () => {
    expect(computeMetrics([{ review: review(), runs: [failed] }])).toMatchObject({
      spoilerPrecision: null,
      spoilerRecall: null,
      realQuotes: null,
    });
  });

  it('counts the reviews in which all runs agree, whatever the quotes are', () => {
    const otherQuote = run({ acting: { sentiment: 'positive', quote: 'Great' } });
    const metrics = computeMetrics([
      { review: review(), runs: [run(), otherQuote] },
      { review: review(), runs: [run(), run({}, { overall: 'negative' })] },
    ]);

    expect(metrics.agreement).toBe(1 / 2);
  });

  it('does not count runs that all failed as agreement', () => {
    expect(computeMetrics([{ review: review(), runs: [failed, failed] }]).agreement).toBe(0);
  });

  it('computes the average number of tokens', () => {
    const runs = [run({}, { tokens: 700 }), run({}, { tokens: 800 })];
    expect(computeMetrics([{ review: review(), runs }]).averageTokens).toBe(750);
  });

  it('computes the average time and the p95', () => {
    // 1, 2, ... 20: the average is 10.5, and 19 of the 20 runs took 19 or less
    const runs = Array.from({ length: 20 }, (_, i) => run({}, { ms: 20 - i }));

    expect(computeMetrics([{ review: review(), runs }])).toMatchObject({
      averageMs: 10.5,
      p95Ms: 19,
    });
  });
});

describe('listMistakes', () => {
  it('lists what was wrong and in how many runs', () => {
    const wrong = run({ plot: notMentioned }, { isSpoiler: true });

    expect(listMistakes({ review: review(), runs: [wrong, wrong, run(), failed] })).toEqual([
      'plot: negative, got not_mentioned (2)',
      'spoiler: false, got true (2)',
      'no valid answer (1)',
    ]);
  });

  it('is empty when everything is correct', () => {
    expect(listMistakes({ review: review(), runs: [run()] })).toEqual([]);
  });
});

describe('dataset', () => {
  it('has 10 reviews for improving the prompt and 30 other ones for the results', () => {
    expect(dataset.filter(({ set }) => set === 'improve')).toHaveLength(10);
    expect(dataset.filter(({ set }) => set === 'final')).toHaveLength(30);
    expect(new Set(dataset.map(({ id }) => id)).size).toBe(40);
    expect(new Set(dataset.map(({ text }) => text)).size).toBe(40);
  });

  it.each(['improve', 'final'])('has a very long review in the %s set', (name) => {
    const lengths = dataset.filter(({ set }) => set === name).map(({ text }) => text.length);
    expect(Math.max(...lengths)).toBeGreaterThan(1800);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(2000); // the most the API accepts
  });
});
