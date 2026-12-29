import request from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import type { RawAnalysis } from '../../src/modules/analysis/analysis.schemas';
import { RulesAnalyzer } from '../../src/modules/analysis/rulesAnalyzer';
import { ReviewModel } from '../../src/modules/reviews/review.model';
import { auth, createMovie, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();

// The rules version by default. Single tests replace one call to make it fail or wait.
const analyze = vi.fn<(text: string) => Promise<RawAnalysis>>();
const container = createContainer({ analyzer: { analyze } });
const app = createApp({ container });
const { analysis } = container.services;

beforeEach(() => {
  analyze.mockReset().mockImplementation((text) => new RulesAnalyzer().analyze(text));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  await analysis.whenIdle(); // before the database is emptied
  vi.restoreAllMocks();
});

const BAD = 'The acting is terrible.';
const GOOD = 'The acting is great.';

async function addReview(body: Record<string, unknown>) {
  const { token } = await createUser();
  const movie = await createMovie(app, token);
  const res = await request(app)
    .post(`/api/movies/${movie.id}/reviews`)
    .set(auth(token))
    .send(body);
  const id: string = res.body.data.id;
  return {
    id,
    res,
    edit: (change: Record<string, unknown>) =>
      request(app).patch(`/api/reviews/${id}`).set(auth(token)).send(change),
    remove: () => request(app).delete(`/api/reviews/${id}`).set(auth(token)),
  };
}

const read = async (id: string) => (await request(app).get(`/api/reviews/${id}`)).body.data;

/** The next analysis waits until finish() is called. */
function holdNextAnalysis() {
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  let started = () => {};
  const hasStarted = new Promise<void>((resolve) => (started = resolve));
  analyze.mockImplementationOnce(async (text) => {
    started();
    await held;
    return new RulesAnalyzer().analyze(text);
  });
  return { finish, hasStarted };
}

describe('Analysis of a new review', () => {
  it('answers before the analysis is done, and shows the result later', async () => {
    const { finish } = holdNextAnalysis();

    const { id, res } = await addReview({ rating: 8, text: BAD });
    expect(res.status).toBe(201);
    expect(res.body.data.analysis).toEqual({ status: 'pending' });

    finish();
    await analysis.whenIdle();
    const review = await read(id);
    expect(review.analysis).toMatchObject({
      status: 'done',
      aspects: {
        acting: { sentiment: 'negative', quote: BAD },
        plot: { sentiment: 'not_mentioned', quote: '' },
      },
      spoiler: { isSpoiler: false, reason: '' },
      overall: 'negative',
      mismatch: true,
    });
    expect(review.updatedAt).toBe(res.body.data.updatedAt);
  });

  it('has status none and is not analyzed when there is no text', async () => {
    const { id, res, edit } = await addReview({ rating: 8 });
    expect(res.body.data.analysis).toEqual({ status: 'none' });

    expect((await edit({ rating: 3 })).body.data.analysis).toEqual({ status: 'none' });
    await analysis.whenIdle();
    expect((await read(id)).analysis).toEqual({ status: 'none' });
    expect(analyze).not.toHaveBeenCalled();
  });

  it('keeps the review when the analyzer fails, and goes on to the next one', async () => {
    analyze.mockRejectedValueOnce(new Error('model is down'));

    const failed = await addReview({ rating: 8, text: BAD });
    const next = await addReview({ rating: 8, text: BAD });
    await analysis.whenIdle();

    expect(failed.res.status).toBe(201);
    expect(await read(failed.id)).toMatchObject({ text: BAD, analysis: { status: 'failed' } });
    expect((await read(next.id)).analysis.status).toBe('done');
  });

  it('ignores an analysis sent by the client', async () => {
    const fake = { status: 'done', overall: 'positive', mismatch: false };
    const { id, res, edit } = await addReview({ rating: 8, text: BAD, analysis: fake });
    expect(res.body.data.analysis).toEqual({ status: 'pending' });

    await edit({ rating: 9, analysis: fake });
    await analysis.whenIdle();
    expect((await read(id)).analysis).toMatchObject({ overall: 'negative', mismatch: true });
  });
});

describe('Analysis of an edited review', () => {
  it('removes the old result at once and stores a new one', async () => {
    const { id, edit } = await addReview({ rating: 8, text: BAD });
    await analysis.whenIdle();

    const { finish } = holdNextAnalysis();
    expect((await edit({ text: GOOD })).body.data.analysis).toEqual({ status: 'pending' });

    finish();
    await analysis.whenIdle();
    expect((await read(id)).analysis).toMatchObject({ overall: 'positive', mismatch: false });
  });

  it('keeps the result when only the rating changes, and compares it with the new rating', async () => {
    const { edit } = await addReview({ rating: 8, text: BAD });
    await analysis.whenIdle();

    const res = await edit({ rating: 2 });

    expect(res.body.data.analysis).toMatchObject({ status: 'done', mismatch: false });
    await analysis.whenIdle();
    expect(analyze).toHaveBeenCalledTimes(1);
    expect((await edit({ rating: 5 })).body.data.analysis.mismatch).toBe(true);
  });

  it('tries a failed analysis again when the rating changes', async () => {
    analyze.mockRejectedValueOnce(new Error('model is down'));
    const { id, edit } = await addReview({ rating: 8, text: BAD });
    await analysis.whenIdle();

    await edit({ rating: 2 });
    await analysis.whenIdle();

    expect((await read(id)).analysis).toMatchObject({ status: 'done', mismatch: false });
  });

  it('does not store a result when the text changed during the analysis', async () => {
    const { finish, hasStarted } = holdNextAnalysis();
    const { id, edit } = await addReview({ rating: 8, text: BAD });
    await hasStarted;
    await edit({ text: GOOD });
    const afterEdit = holdNextAnalysis();

    finish();
    await afterEdit.hasStarted; // the first result was already handled
    expect((await read(id)).analysis).toEqual({ status: 'pending' });

    afterEdit.finish();
    await analysis.whenIdle();
    expect((await read(id)).analysis).toMatchObject({ status: 'done', mismatch: false });
  });

  it('stores the result when only the rating changed during the analysis', async () => {
    const { finish, hasStarted } = holdNextAnalysis();
    const { id, edit } = await addReview({ rating: 8, text: BAD });
    await hasStarted;
    await edit({ rating: 2 });

    finish();
    await analysis.whenIdle();

    expect((await read(id)).analysis).toMatchObject({ status: 'done', mismatch: false });
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('copes with a review that is deleted during the analysis', async () => {
    const { finish, hasStarted } = holdNextAnalysis();
    const { id, remove } = await addReview({ rating: 8, text: BAD });
    await hasStarted;
    expect((await remove()).status).toBe(204);

    finish();
    await analysis.whenIdle();
    expect(await ReviewModel.findById(id)).toBeNull();
  });
});

describe('startMissing', () => {
  /** Inserted without Mongoose defaults, like the reviews that existed before the analysis. */
  async function insertOld(fields: Record<string, unknown>) {
    const ids = { movie: new Types.ObjectId(), user: new Types.ObjectId() };
    const { insertedId } = await ReviewModel.collection.insertOne({ ...ids, rating: 8, ...fields });
    return insertedId.toString();
  }

  it('analyzes old, pending and failed reviews, and nothing else', async () => {
    const missing = await Promise.all([
      insertOld({ text: BAD }),
      insertOld({ text: BAD, analysis: { status: 'pending' } }),
      insertOld({ text: BAD, analysis: { status: 'failed' } }),
    ]);
    await insertOld({});
    await insertOld({ text: '' });
    await insertOld({ text: GOOD, analysis: { status: 'done' } });
    expect((await read(missing[0])).analysis).toEqual({ status: 'pending' });

    await analysis.startMissing();
    await analysis.whenIdle();

    expect(analyze.mock.calls).toEqual([[BAD], [BAD], [BAD]]);
    for (const id of missing) expect((await read(id)).analysis.status).toBe('done');
  });
});

it('runs one analysis at a time, and survives a database error', async () => {
  const { finish, hasStarted } = holdNextAnalysis();
  await addReview({ rating: 8, text: BAD });
  const second = await addReview({ rating: 8, text: GOOD });
  await hasStarted;
  expect(analyze).toHaveBeenCalledTimes(1);

  vi.spyOn(container.repositories.reviews, 'saveAnalysis').mockRejectedValueOnce(new Error('db'));
  finish();
  await analysis.whenIdle();
  expect((await read(second.id)).analysis.status).toBe('done');
});
