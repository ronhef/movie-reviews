import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import type { RawAnalysis } from '../../src/modules/analysis/analysis.schemas';
import { RulesAnalyzer } from '../../src/modules/analysis/rulesAnalyzer';
import { MovieModel } from '../../src/modules/movies/movie.model';
import { auth, createMovie, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();

const analyze = vi.fn<(text: string) => Promise<RawAnalysis>>();
const container = createContainer({ analyzer: { analyze } });
const app = createApp({ container });
const { analysis, movies } = container.services;

let movieId: string;

beforeEach(async () => {
  analyze.mockReset().mockImplementation((text) => new RulesAnalyzer().analyze(text));
  const { token } = await createUser();
  movieId = (await createMovie(app, token)).id;
});
afterEach(async () => {
  await analysis.whenIdle(); // before the database is emptied
  vi.restoreAllMocks();
});

const BAD = 'The acting is terrible.';
const GOOD = 'The acting is great.';

/** Adds a review by a new user. */
async function addReview(body: Record<string, unknown>) {
  const { token } = await createUser();
  const res = await request(app)
    .post(`/api/movies/${movieId}/reviews`)
    .set(auth(token))
    .send({ rating: 8, ...body });
  const url = `/api/reviews/${res.body.data.id}`;
  return {
    edit: (change: Record<string, unknown>) =>
      request(app).patch(url).set(auth(token)).send(change),
    remove: () => request(app).delete(url).set(auth(token)),
  };
}

const readMovie = async () => (await request(app).get(`/api/movies/${movieId}`)).body.data;

/** The opinions about the acting, after all analyses are done. */
async function acting() {
  await analysis.whenIdle();
  return (await readMovie()).aspects.acting;
}

it('shows zeros for a movie without reviews', async () => {
  const none = { positive: 0, negative: 0, mixed: 0 };
  expect((await readMovie()).aspects).toEqual({
    acting: none,
    plot: none,
    directing: none,
    cinematography: none,
    music: none,
  });
});

it('counts reviews that arrive together, without changing updatedAt', async () => {
  const { updatedAt } = await readMovie();

  await Promise.all([
    addReview({ text: GOOD }),
    addReview({ text: GOOD }),
    addReview({ text: BAD }),
  ]);

  expect(await acting()).toEqual({ positive: 2, negative: 1, mixed: 0 });
  expect((await readMovie()).updatedAt).toBe(updatedAt);
});

it('follows an edited text: the old opinion disappears at once, the new one comes later', async () => {
  const { edit } = await addReview({ text: GOOD });
  expect(await acting()).toEqual({ positive: 1, negative: 0, mixed: 0 });

  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  analyze.mockImplementationOnce(async (text) => {
    await held;
    return new RulesAnalyzer().analyze(text);
  });
  await edit({ text: BAD });
  expect((await readMovie()).aspects.acting).toEqual({ positive: 0, negative: 0, mixed: 0 });

  finish();
  expect(await acting()).toEqual({ positive: 0, negative: 1, mixed: 0 });
});

it('stops counting a review that is deleted or loses its text', async () => {
  const deleted = await addReview({ text: GOOD });
  const emptied = await addReview({ text: GOOD });
  await addReview({ text: BAD });
  expect(await acting()).toEqual({ positive: 2, negative: 1, mixed: 0 });

  await deleted.remove();
  expect(await acting()).toEqual({ positive: 1, negative: 1, mixed: 0 });

  await emptied.edit({ text: '' });
  expect(await acting()).toEqual({ positive: 0, negative: 1, mixed: 0 });
});

it('does not count a failed analysis', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  analyze.mockRejectedValueOnce(new Error('model is down'));

  await addReview({ text: GOOD });

  expect(await acting()).toEqual({ positive: 0, negative: 0, mixed: 0 });
  expect((await readMovie()).reviewsCount).toBe(1);
});

it('ignores a summary sent by the client', async () => {
  const { token } = await createUser();
  const aspects = { acting: { positive: 99, negative: 0, mixed: 0 } };

  const created = await createMovie(app, token, { aspects });
  const edited = await request(app)
    .patch(`/api/movies/${created.id}`)
    .set(auth(token))
    .send({ title: 'New title', aspects });

  expect(created.aspects.acting.positive).toBe(0);
  expect(edited.body.data.aspects.acting.positive).toBe(0);
});

it('recalculateAllStats also corrects a movie that has no reviews left', async () => {
  await MovieModel.updateOne({ _id: movieId }, { reviewsCount: 1, 'aspects.acting.positive': 1 });

  await movies.recalculateAllStats();

  expect(await readMovie()).toMatchObject({
    reviewsCount: 0,
    aspects: { acting: { positive: 0 } },
  });
});

it('recalculateAllStats goes on to the next movie after an error', async () => {
  const { token } = await createUser();
  const other = await createMovie(app, token);
  await MovieModel.updateMany({}, { reviewsCount: 9 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(container.repositories.reviews, 'statsForMovie').mockRejectedValueOnce(new Error('db'));

  await movies.recalculateAllStats();

  // One of the two failed, whichever came first
  const counts = await MovieModel.find({ _id: { $in: [movieId, other.id] } }).distinct(
    'reviewsCount',
  );
  expect(counts.sort()).toEqual([0, 9]);
});

it('recalculateAllStats fills in a summary that is missing', async () => {
  await addReview({ text: GOOD });
  await analysis.whenIdle();
  await MovieModel.collection.updateMany({}, { $unset: { aspects: 1 } });
  expect(await acting()).toEqual({ positive: 0, negative: 0, mixed: 0 });

  await movies.recalculateAllStats();

  expect(await acting()).toEqual({ positive: 1, negative: 0, mixed: 0 });
});
