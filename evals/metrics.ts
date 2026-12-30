import { ASPECTS, type RawAnalysis } from '../src/modules/analysis/analysis.schemas';
import { checkQuotes, isMismatch, isQuoteInText } from '../src/modules/analysis/finishAnalysis';
import type { LabelledReview } from './dataset';

/** One analysis of one review. `raw` is null when the analyzer failed. */
export interface Run {
  raw: RawAnalysis | null;
  ms: number;
  /** Of the prompt and the answer, including the second try. 0 without a model. */
  tokens: number;
}

/** All the runs of one version on one review. */
export interface ReviewRuns {
  review: LabelledReview;
  runs: Run[];
}

/** Every metric is a share between 0 and 1, or null when there was nothing to measure. */
export function computeMetrics(results: ReviewRuns[]) {
  const all = results.flatMap(({ review, runs }) =>
    runs.map((run) => ({ review, run, answer: finalAnswer(run, review) })),
  );
  // A failed run has no answer, so all of its aspects count as wrong.
  const aspects = all.flatMap(({ review, answer }) =>
    ASPECTS.map((aspect) => ({
      expected: review.labels.aspects[aspect],
      actual: answer?.[aspect],
    })),
  );
  const mentioned = aspects.filter(({ expected }) => expected !== 'not_mentioned');
  const spoiler = all.map(({ review, answer }) => ({
    expected: review.labels.spoiler,
    actual: answer?.spoiler === true,
  }));
  const mismatch = all.map(({ review, answer }) => ({
    expected: isMismatch(review.labels.overall, review.rating),
    actual: answer?.mismatch === true,
  }));
  // Checked on the raw answer, before `checkQuotes` removes the wrong ones.
  const quotes = all.flatMap(({ review, run }) =>
    Object.values(run.raw?.aspects ?? {})
      .filter(({ sentiment }) => sentiment !== 'not_mentioned')
      .map(({ quote }) => isQuoteInText(quote, review.text)),
  );
  const times = all.map(({ run }) => run.ms).sort((a, b) => a - b);

  return {
    aspectAccuracy: share(aspects, isCorrect),
    mentionedAspectAccuracy: share(mentioned, isCorrect),
    spoilerPrecision: precision(spoiler),
    spoilerRecall: recall(spoiler),
    mismatchPrecision: precision(mismatch),
    mismatchRecall: recall(mismatch),
    validAnswers: share(all, ({ run }) => run.raw !== null),
    realQuotes: share(quotes, (isReal) => isReal),
    agreement: share(results, runsAgree),
    averageMs: average(times),
    // 95% of the runs were at least this fast
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    averageTokens: average(all.map(({ run }) => run.tokens)),
  };
}

export type Metrics = ReturnType<typeof computeMetrics>;

/** What was wrong in a review, and in how many runs, e.g. "plot: negative, got mixed (3)". */
export function listMistakes({ review, runs }: ReviewRuns): string[] {
  const { aspects, spoiler, overall } = review.labels;
  const expected = { ...aspects, spoiler, overall };
  const counts = new Map<string, number>();
  for (const run of runs) {
    const answer = finalAnswer(run, review);
    const wrong = answer
      ? ([...ASPECTS, 'spoiler', 'overall'] as const)
          .filter((field) => answer[field] !== expected[field])
          .map((field) => `${field}: ${expected[field]}, got ${answer[field]}`)
      : ['no valid answer'];
    for (const mistake of wrong) counts.set(mistake, (counts.get(mistake) ?? 0) + 1);
  }
  return [...counts].map(([mistake, count]) => `${mistake} (${count})`);
}

/** The answer as the application would show it: after checking the quotes and the rating. */
function finalAnswer({ raw }: Run, { text, rating }: LabelledReview) {
  if (!raw) return null;
  const { aspects, spoiler, overall } = checkQuotes(raw, text);
  return {
    acting: aspects.acting.sentiment,
    plot: aspects.plot.sentiment,
    directing: aspects.directing.sentiment,
    cinematography: aspects.cinematography.sentiment,
    music: aspects.music.sentiment,
    spoiler: spoiler.isSpoiler,
    overall,
    mismatch: isMismatch(overall, rating),
  };
}

/** Whether all runs gave the same valid answer. Quotes and reasons may differ. */
function runsAgree({ review, runs }: ReviewRuns): boolean {
  if (runs.some(({ raw }) => raw === null)) return false;
  return new Set(runs.map((run) => JSON.stringify(finalAnswer(run, review)))).size === 1;
}

interface YesNo {
  expected: boolean;
  actual: boolean;
}

/** Of the reviews that were marked, how many really should be. */
const precision = (answers: YesNo[]) =>
  share(
    answers.filter(({ actual }) => actual),
    isCorrect,
  );

/** Of the reviews that should be marked, how many were. */
const recall = (answers: YesNo[]) =>
  share(
    answers.filter(({ expected }) => expected),
    isCorrect,
  );

const isCorrect = ({ expected, actual }: { expected: unknown; actual: unknown }) =>
  expected === actual;

const average = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

function share<T>(items: T[], matches: (item: T) => boolean): number | null {
  return items.length === 0 ? null : items.filter(matches).length / items.length;
}
