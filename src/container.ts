import { BaseService } from './core/crud/BaseService';
import { AuthService } from './modules/auth/auth.service';
import { MovieRepository, MovieService } from './modules/movies/movie.service';
import { ReviewRepository } from './modules/reviews/review.repository';
import { ReviewService } from './modules/reviews/review.service';
import { UserRepository } from './modules/users/user.repository';

/** Builds every repository and service once and wires their dependencies. */
export function createContainer() {
  const userRepository = new UserRepository();
  const movieRepository = new MovieRepository();
  const reviewRepository = new ReviewRepository();

  const movieService = new MovieService(movieRepository, reviewRepository);

  return {
    repositories: { users: userRepository, movies: movieRepository, reviews: reviewRepository },
    services: {
      auth: new AuthService(userRepository),
      // No user-specific rules yet, so the generic service is enough.
      users: new BaseService(userRepository, { resourceName: 'User' }),
      movies: movieService,
      reviews: new ReviewService(reviewRepository, movieService),
    },
  };
}

export type Container = ReturnType<typeof createContainer>;
