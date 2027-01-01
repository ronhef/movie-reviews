import { Types } from 'mongoose';
import { FIRST_FILM_YEAR, MovieModel } from '../../src/modules/movies/movie.model';
import { useTestDb } from '../setup/db';

useTestDb();

const valid = (overrides: Record<string, unknown> = {}) => ({
  title: 'Dune',
  releaseYear: 2021,
  director: 'Denis Villeneuve',
  createdBy: new Types.ObjectId(),
  ...overrides,
});

describe('Movie model', () => {
  it('fills in defaults and trims text', async () => {
    const movie = await MovieModel.create(valid({ title: '  Dune ' }));
    expect(movie.toJSON()).toMatchObject({
      title: 'Dune',
      genres: [],
      actors: [],
      avgRating: 0,
      reviewsCount: 0,
    });
  });

  it.each(['title', 'releaseYear', 'director', 'createdBy'])('requires %s', async (field) => {
    await expect(MovieModel.create(valid({ [field]: undefined }))).rejects.toThrow(field);
  });

  it.each([
    ['a title over 200 characters', { title: 'x'.repeat(201) }],
    ['a director over 100 characters', { director: 'x'.repeat(101) }],
    ['a description over 20000 characters', { description: 'x'.repeat(20001) }],
    ['a year before the first film', { releaseYear: FIRST_FILM_YEAR - 1 }],
    ['a year that is not a number', { releaseYear: 'soon' }],
  ])('rejects %s', async (_name, overrides) => {
    await expect(MovieModel.create(valid(overrides))).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  it('rejects the same title and year, ignoring case', async () => {
    await MovieModel.create(valid());
    await expect(MovieModel.create(valid({ title: 'DUNE' }))).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('allows a remake with the same title from another year', async () => {
    await MovieModel.create(valid());
    await expect(MovieModel.create(valid({ releaseYear: 1984 }))).resolves.toBeDefined();
  });
});
