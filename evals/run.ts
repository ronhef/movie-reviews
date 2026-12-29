/**
 * Runs every version on the labelled reviews, 3 times each, and compares the answers with ours.
 *
 * npm run eval              the 30 final reviews. Writes evals/results.md, and fails when the
 *                           version chosen by ANALYZER is below the threshold
 * npm run eval -- improve   the 10 reviews for working on the prompt. Only prints
 */
import { writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
import type { ReviewAnalyzer } from '../src/modules/analysis/analyzer';
import { analyzers } from '../src/modules/analysis/analyzers';
import { dataset } from './dataset';
import { computeMetrics, listMistakes, type Metrics, type ReviewRuns, type Run } from './metrics';

const RUNS = 3;

/** Decided before the first run with a model, see SPEC.md. */
const THRESHOLD = { aspectAccuracy: 0.8, mentionedAspectAccuracy: 0.7, validAnswers: 0.95 };

const percent = (value: number | null) => (value === null ? '-' : `${Math.round(value * 100)}%`);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

const ROWS: [string, (metrics: Metrics) => string][] = [
  ['Aspects: correct', (m) => percent(m.aspectAccuracy)],
  ['Aspects: correct, only the mentioned ones', (m) => percent(m.mentionedAspectAccuracy)],
  ['Spoiler: precision', (m) => percent(m.spoilerPrecision)],
  ['Spoiler: recall', (m) => percent(m.spoilerRecall)],
  ['Mismatch: precision', (m) => percent(m.mismatchPrecision)],
  ['Mismatch: recall', (m) => percent(m.mismatchRecall)],
  ['Valid answers', (m) => percent(m.validAnswers)],
  ['Real quotes', (m) => percent(m.realQuotes)],
  ['Same answer in all runs', (m) => percent(m.agreement)],
  ['Time: average', (m) => seconds(m.averageMs)],
  ['Time: p95', (m) => seconds(m.p95Ms)],
];

async function runOnce(analyzer: ReviewAnalyzer, text: string): Promise<Run> {
  const start = performance.now();
  const raw = await analyzer.analyze(text).catch((err: unknown) => {
    console.error('Analysis failed:', err);
    return null;
  });
  return { raw, ms: performance.now() - start };
}

async function main() {
  dotenv.config({ quiet: true });
  const chosen = process.env.ANALYZER ?? 'rules';
  if (!(chosen in analyzers)) throw new Error(`Unknown ANALYZER: ${chosen}`);
  const set = process.argv[2] === 'improve' ? 'improve' : 'final';
  const reviews = dataset.filter((review) => review.set === set);

  const versions: { name: string; results: ReviewRuns[]; metrics: Metrics }[] = [];
  for (const [name, create] of Object.entries(analyzers)) {
    const analyzer = create();
    const results: ReviewRuns[] = [];
    // One at a time, as in the application, so that the times are realistic
    for (const review of reviews) {
      const runs: Run[] = [];
      for (let i = 0; i < RUNS; i++) runs.push(await runOnce(analyzer, review.text));
      results.push({ review, runs });
    }
    versions.push({ name, results, metrics: computeMetrics(results) });
  }

  const report = [
    '# Eval results',
    '',
    `Written by \`npm run eval\`. ${reviews.length} reviews, ${RUNS} runs of each.`,
    '',
    `| Metric | ${versions.map(({ name }) => name).join(' | ')} |`,
    `| --- |${' --- |'.repeat(versions.length)}`,
    ...ROWS.map(
      ([title, show]) =>
        `| ${title} | ${versions.map(({ metrics }) => show(metrics)).join(' | ')} |`,
    ),
    ...versions.flatMap(({ name, results }) => [
      '',
      `## Mistakes of ${name}`,
      '',
      'The label, what the version answered, and in how many runs.',
      '',
      ...results
        .map((result) => ({ id: result.review.id, mistakes: listMistakes(result) }))
        .filter(({ mistakes }) => mistakes.length > 0)
        .map(({ id, mistakes }) => `- Review ${id}: ${mistakes.join('; ')}`),
    ]),
    '',
  ].join('\n');
  console.log(report);
  if (set === 'improve') return;

  writeFileSync('evals/results.md', report);
  const { metrics } = versions.find(({ name }) => name === chosen)!;
  for (const [name, minimum] of Object.entries(THRESHOLD)) {
    const value = metrics[name as keyof typeof THRESHOLD];
    if (value !== null && value >= minimum) continue;
    console.error(
      `${chosen} is below the threshold: ${name} ${percent(value)} < ${percent(minimum)}`,
    );
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
