import { AuthService } from './modules/auth/auth.service';
import { MovieRepository, MovieService } from './modules/movies/movie.service';
import { ReviewRepository } from './modules/reviews/review.repository';
import { ReviewService } from './modules/reviews/review.service';
import { UserRepository } from './modules/users/user.repository';
import { UserService } from './modules/users/user.service';

/** Builds every repository and service once and wires their dependencies. */
export function createContainer() {
  const userRepository = new UserRepository();
  const movieRepository = new MovieRepository();
  const reviewRepository = new ReviewRepository();

  const movieService = new MovieService(movieRepository, reviewRepository, userRepository);

  return {
    repositories: { users: userRepository, movies: movieRepository, reviews: reviewRepository },
    services: {
      auth: new AuthService(userRepository),
      users: new UserService(userRepository, reviewRepository, movieService),
      movies: movieService,
      reviews: new ReviewService(reviewRepository, movieService, userRepository),
    },
  };
}

export type Container = ReturnType<typeof createContainer>;
