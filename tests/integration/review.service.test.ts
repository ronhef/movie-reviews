import { Types } from 'mongoose';
import { createContainer } from '../../src/container';
import { MovieModel } from '../../src/modules/movies/movie.model';
import { ReviewModel } from '../../src/modules/reviews/review.model';
import { createUser, movieInput } from '../helpers/factories';
import { useTestDb } from '../setup/db';

useTestDb();
const { services, repositories } = createContainer();

const newMovie = () => MovieModel.create({ ...movieInput(), createdBy: new Types.ObjectId() });
const addReview = (movieId: string, rating: number) =>
  ReviewModel.create({ movie: movieId, user: new Types.ObjectId(), rating });

describe('Rating consistency', () => {
  it('a slow calculation does not overwrite a newer one', async () => {
    const { id } = await newMovie();
    await addReview(id, 2);

    // Hold the first calculation after it has read the reviews, until a second one is done.
    const original = repositories.reviews.statsForMovie.bind(repositories.reviews);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let hasRead = () => {};
    const read = new Promise<void>((resolve) => (hasRead = resolve));
    const spy = vi
      .spyOn(repositories.reviews, 'statsForMovie')
      .mockImplementationOnce(async (movieId) => {
        const stats = await original(movieId);
        hasRead();
        await released;
        return stats;
      });

    const slow = services.movies.recalculateStats(id);
    await read;
    await addReview(id, 10);
    await services.movies.recalculateStats(id);
    release();
    await slow;
    spy.mockRestore();

    expect(await MovieModel.findById(id)).toMatchObject({ avgRating: 6, reviewsCount: 2 });
  });

  it('does not leave a review behind when its movie was deleted meanwhile', async () => {
    const user = { id: (await createUser()).user.id as string, role: 'user' as const };
    const deletedMovie = new Types.ObjectId().toString();

    await expect(
      services.reviews.create({ rating: 5 }, { user, scope: { movie: deletedMovie } }),
    ).rejects.toMatchObject({ statusCode: 404, message: 'Movie not found' });
    expect(await ReviewModel.countDocuments()).toBe(0);
  });
});
