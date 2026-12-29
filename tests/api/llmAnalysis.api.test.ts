import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import type { LlmAnswer, LlmClient } from '../../src/core/llm/LlmClient';
import { analyzers } from '../../src/modules/analysis/analyzers';
import { auth, createMovie, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();

const complete = vi.fn<() => Promise<LlmAnswer>>();
const llm: LlmClient = { complete };
const container = createContainer({ analyzer: analyzers['llm-basic'](llm) });
const app = createApp({ container });

beforeEach(() => {
  complete.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Adds a review, waits for its analysis, and reads it again. */
async function addReview(text: string) {
  const { token } = await createUser();
  const movie = await createMovie(app, token);
  const created = await request(app)
    .post(`/api/movies/${movie.id}/reviews`)
    .set(auth(token))
    .send({ rating: 3, text });
  expect(created.status).toBe(201);
  await container.services.analysis.whenIdle();
  return (await request(app).get(`/api/reviews/${created.body.data.id}`)).body.data;
}

it('stores the answer of the model, without a quote that is not in the review', async () => {
  const none = { sentiment: 'not_mentioned', quote: '' };
  const answer = {
    aspects: {
      acting: { sentiment: 'positive', quote: 'Great acting' },
      plot: { sentiment: 'negative', quote: 'The plot is boring' }, // invented
      directing: none,
      cinematography: none,
      music: none,
    },
    spoiler: { isSpoiler: false, reason: 'It does not tell what happens.' },
    overall: 'positive',
  };
  complete.mockResolvedValue({ text: JSON.stringify(answer), tokens: 10 });

  const review = await addReview('Great acting!');

  expect(review.analysis).toEqual({
    ...answer,
    aspects: { ...answer.aspects, plot: none },
    status: 'done',
    mismatch: true,
  });
});

it.each([
  ['the model is down', () => Promise.reject(new Error('fetch failed'))],
  ['the answers are not valid', () => Promise.resolve({ text: 'Sure! Here it is:', tokens: 10 })],
])('keeps the review when %s', async (_name, behave) => {
  complete.mockImplementation(behave);

  const review = await addReview('Great acting!');

  expect(review).toMatchObject({ text: 'Great acting!', analysis: { status: 'failed' } });
});
