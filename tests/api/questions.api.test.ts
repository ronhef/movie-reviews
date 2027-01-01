import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import type { LlmAnswer, LlmRequest } from '../../src/core/llm/LlmClient';
import type { Passage } from '../../src/modules/questions/retriever';
import { AnswerEntity } from '../../src/modules/questions/question.schemas';
import { auth, createMovie, createUser } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();

const complete = vi.fn<(request: LlmRequest) => Promise<LlmAnswer>>();
const search = vi.fn<(question: string) => Promise<Passage[] | null>>();
const questionRateLimit = { windowMs: 60_000, max: 1000 };
/** With a search that finds what the test decides. */
const app = createApp({
  container: createContainer({ llm: { complete }, retriever: { search } }),
  questionRateLimit,
});
/** As configured: without a search. */
const appA = createApp({ container: createContainer({ llm: { complete } }), questionRateLimit });

/** One answer of the model for each call, in order. A translation is plain text. */
const modelSays = (...answers: (object | string)[]) =>
  answers.forEach((a) => {
    const text = typeof a === 'string' ? a : JSON.stringify(a);
    complete.mockResolvedValueOnce({ text, tokens: 10 });
  });

async function ask(question: unknown, target = app) {
  const { token } = await createUser();
  return request(target).post('/api/questions').set(auth(token)).send({ question });
}

const passages: Passage[] = [
  { movieId: 'm1', text: 'Inception (2010). Director: Christopher Nolan.' },
  { movieId: 'm1', reviewId: 'r1', text: 'Inception (2010). The ending annoyed me.' },
];
const noInformation = {
  hasAnswer: false,
  answer: 'There is not enough information to answer this question.',
  sources: [],
};

beforeEach(() => {
  complete.mockReset();
  search.mockReset().mockResolvedValue(passages);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('answers with the sources it used', async () => {
  modelSays({ hasAnswer: true, answer: 'The ending.', sources: [2] });

  const res = await ask("  What didn't people like?  ");

  expect(res.status).toBe(200);
  expect(res.body.data).toEqual({
    hasAnswer: true,
    answer: 'The ending.',
    sources: [{ movieId: 'm1', reviewId: 'r1' }],
  });
  AnswerEntity.strict().parse(res.body.data);
  expect(search).toHaveBeenCalledWith("What didn't people like?");
});

it('says that there is no information, without asking the model, when nothing was found', async () => {
  search.mockResolvedValue([]);
  expect((await ask('Who directed Titanic?')).body.data).toEqual(noInformation);
  expect(complete).not.toHaveBeenCalled();
});

it('replaces an answer without real sources', async () => {
  modelSays({ hasAnswer: true, answer: 'Everybody loved it.', sources: [7] });
  expect((await ask('Is it good?')).body.data).toEqual(noInformation);
});

it('version A answers without a search and without sources', async () => {
  modelSays({ hasAnswer: true, answer: 'Bong Joon-ho.', sources: [1] });
  const res = await ask('Who directed Parasite?', appA);
  expect(res.body.data).toEqual({ hasAnswer: true, answer: 'Bong Joon-ho.', sources: [] });
});

describe('a question in Hebrew', () => {
  it('is searched and answered in English, and the answer is translated', async () => {
    const { token } = await createUser();
    await createMovie(app, token, { title: 'Inception' });
    modelSays(
      'Who directed Inception?\n',
      { hasAnswer: true, answer: 'Christopher Nolan.', sources: [1] },
      'כריסטופר נולאן.',
    );

    const res = await ask('מי ביים את התחלה?');

    expect(res.body.data).toEqual({
      hasAnswer: true,
      answer: 'כריסטופר נולאן.',
      sources: [{ movieId: 'm1' }],
    });
    expect(search).toHaveBeenCalledWith('Who directed Inception?');
    const [toEnglish, answer, toHebrew] = complete.mock.calls.map(([sent]) => sent.user);
    expect(toEnglish).toBe('Movies:\nInception\n\nQuestion: מי ביים את התחלה?');
    expect(answer).toContain('Question: Who directed Inception?');
    expect(toHebrew).toBe('Text: Christopher Nolan.');
  });

  it('is translated on a second try after a failure', async () => {
    complete.mockRejectedValueOnce(new Error('token repeat limit reached'));
    modelSays(
      'Who directed Inception?',
      { hasAnswer: true, answer: 'Christopher Nolan.', sources: [1] },
      'x'.repeat(3001),
      'כריסטופר נולאן.',
    );

    const res = await ask('מי ביים את התחלה?');

    expect(res.body.data.answer).toBe('כריסטופר נולאן.');
    expect(complete.mock.calls.map(([sent]) => sent.temperature)).toEqual([0, 0.3, 0, 0, 0.3]);
  });

  it('gets "no information" in Hebrew', async () => {
    search.mockResolvedValue([]);
    modelSays('Who directed Titanic?');
    expect((await ask('מי ביים את טיטאניק?')).body.data).toEqual({
      hasAnswer: false,
      answer: 'אין מספיק מידע כדי לענות על השאלה.',
      sources: [],
    });
  });
});

describe('errors', () => {
  it.each([
    ['the model is down', () => Promise.reject(new Error('fetch failed'))],
    ['the answers are not valid', () => Promise.resolve({ text: 'Sure! Nolan', tokens: 10 })],
    ['the answers are empty', () => Promise.resolve({ text: ' ', tokens: 1 })],
  ])('503 when %s, in both languages', async (_name, behave) => {
    complete.mockImplementation(behave);
    for (const question of ['Who directed Inception?', 'מי ביים את התחלה?']) {
      const res = await ask(question);
      expect(res.status).toBe(503);
      expect(res.body.error.message).toMatch(/language model is not available/i);
    }
  });

  it.each([undefined, '', '   ', 5, 'x'.repeat(501)])('400 for the question %j', async (bad) => {
    const res = await ask(bad);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('question');
    expect(complete).not.toHaveBeenCalled();
  });

  it('401 without a login', async () => {
    const res = await request(app).post('/api/questions').send({ question: 'Who?' });
    expect(res.status).toBe(401);
    expect(complete).not.toHaveBeenCalled();
  });

  it('429 after 10 questions in a minute, and other routes still work', async () => {
    const limited = createApp({ container: createContainer({ llm: { complete } }) });
    const askWithoutLogin = () => request(limited).post('/api/questions').send({});
    for (let i = 0; i < 10; i++) expect((await askWithoutLogin()).status).toBe(401);
    expect((await askWithoutLogin()).status).toBe(429);
    expect((await request(limited).get('/api/movies')).status).toBe(200);
  });
});
