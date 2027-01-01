import type { MovieData } from '../../data/data';
import { loadData } from '../../data/loadData';
import { MovieModel } from '../../src/modules/movies/movie.model';
import { ReviewModel } from '../../src/modules/reviews/review.model';
import { UserModel } from '../../src/modules/users/user.model';
import { createUser, movieInput } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();

const notMentioned = { sentiment: 'not_mentioned', quote: '' } as const;
const movie = { title: 'Dune', releaseYear: 2021, director: 'Denis Villeneuve' };
const data: MovieData[] = [
  {
    ...movie,
    reviews: [
      {
        user: 'dana',
        rating: 9,
        text: 'Great acting.',
        createdAt: '2024-05-01T10:00:00.000Z',
        analysis: {
          aspects: {
            acting: { sentiment: 'positive', quote: 'Great acting' },
            plot: notMentioned,
            directing: notMentioned,
            cinematography: notMentioned,
            music: notMentioned,
          },
          spoiler: { isSpoiler: false, reason: '' },
          overall: 'positive',
        },
      },
      { user: 'omri', rating: 4, text: 'Too long.', createdAt: '2025-06-02T10:00:00.000Z' },
    ],
  },
  {
    ...movie,
    title: 'Arrival',
    releaseYear: 2016,
    reviews: [{ user: 'dana', rating: 8, text: 'Quiet.', createdAt: '2026-07-03T10:00:00.000Z' }],
  },
];

describe('loadData', () => {
  it('loads the movies, the writers and the reviews with their dates and analyses', async () => {
    await loadData(data);

    const users = await UserModel.find().sort('username');
    expect(users.map(({ username, role }) => [username, role])).toEqual([
      ['admin', 'admin'],
      ['dana', 'user'],
      ['omri', 'user'],
    ]);

    const dune = await MovieModel.findOne({ title: 'Dune' });
    expect(dune).toMatchObject({ createdBy: users[0]._id, avgRating: 6.5, reviewsCount: 2 });
    expect(dune!.aspects).toMatchObject({ acting: { positive: 1, negative: 0, mixed: 0 } });

    const [first, second] = await ReviewModel.find({ movie: dune!._id }).sort('createdAt');
    const date = new Date('2024-05-01T10:00:00.000Z');
    expect(first).toMatchObject({ user: users[1]._id, createdAt: date, updatedAt: date });
    expect(first.analysis).toMatchObject({ status: 'done', overall: 'positive' });
    expect(second.analysis).toMatchObject({ status: 'pending' });
  });

  it.each([
    ['a user', () => createUser()],
    ['a movie', async () => MovieModel.create({ ...movieInput(), createdBy: '0'.repeat(24) })],
    [
      'a review',
      async () =>
        ReviewModel.create({ movie: '0'.repeat(24), user: '0'.repeat(24), rating: 5, text: 'Ok' }),
    ],
  ])('refuses a database with %s, and changes nothing', async (_name, create) => {
    await create();
    const count = () =>
      Promise.all([UserModel, MovieModel, ReviewModel].map((m) => m.collection.countDocuments()));
    const before = await count();

    await expect(loadData(data)).rejects.toThrow('not empty');

    expect(await count()).toEqual(before);
  });
});
