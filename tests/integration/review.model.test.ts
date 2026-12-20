import { Types } from 'mongoose';
import { useTestDb } from '../setup/db';
import { ReviewModel } from '../../src/modules/reviews/review.model';
import { ReviewRepository } from '../../src/modules/reviews/review.repository';

useTestDb();

const ids = () => ({ movie: new Types.ObjectId(), user: new Types.ObjectId() });

describe('Review model', () => {
  it.each([0, 11, 7.5])('rejects rating %p', async (rating) => {
    await expect(ReviewModel.create({ ...ids(), rating })).rejects.toThrow(/rating/);
  });

  it('allows only one review per user per movie', async () => {
    const pair = ids();
    await ReviewModel.create({ ...pair, rating: 5 });
    await expect(ReviewModel.create({ ...pair, rating: 9 })).rejects.toMatchObject({ code: 11000 });
  });

  it('allows different users to review the same movie', async () => {
    const movie = new Types.ObjectId();
    await ReviewModel.create({ movie, user: new Types.ObjectId(), rating: 5 });
    await expect(
      ReviewModel.create({ movie, user: new Types.ObjectId(), rating: 6 }),
    ).resolves.toBeDefined();
  });

  it('exposes id and hides _id in JSON', async () => {
    const json = (await ReviewModel.create({ ...ids(), rating: 5 })).toJSON() as Record<
      string,
      unknown
    >;
    expect(json.id).toEqual(expect.any(String));
    expect(json._id).toBeUndefined();
  });
});

describe('ReviewRepository.statsForMovie', () => {
  const repo = new ReviewRepository();

  it('returns zeros when there are no reviews', async () => {
    expect(await repo.statsForMovie(new Types.ObjectId().toString())).toEqual({
      avgRating: 0,
      reviewsCount: 0,
    });
  });

  it('averages only that movie, rounded to one decimal', async () => {
    const movie = new Types.ObjectId();
    await ReviewModel.create([
      { movie, user: new Types.ObjectId(), rating: 8 },
      { movie, user: new Types.ObjectId(), rating: 7 },
      { movie, user: new Types.ObjectId(), rating: 8 },
      { movie: new Types.ObjectId(), user: new Types.ObjectId(), rating: 1 },
    ]);
    expect(await repo.statsForMovie(movie.toString())).toEqual({ avgRating: 7.7, reviewsCount: 3 });
  });
});
