import { env } from './config/env';
import { OllamaClient } from './core/llm/OllamaClient';
import { AnalysisService } from './modules/analysis/analysisService';
import type { ReviewAnalyzer } from './modules/analysis/analyzer';
import { analyzers } from './modules/analysis/analyzers';
import { AuthService } from './modules/auth/auth.service';
import { MovieRepository, MovieService } from './modules/movies/movie.service';
import { ReviewRepository } from './modules/reviews/review.repository';
import { ReviewService } from './modules/reviews/review.service';
import { UserRepository } from './modules/users/user.repository';
import { UserService } from './modules/users/user.service';

export interface ContainerOptions {
  /** Defaults to the one chosen by the ANALYZER env var. Tests pass a fake. */
  analyzer?: ReviewAnalyzer;
}

const createAnalyzer = () =>
  analyzers[env.ANALYZER](new OllamaClient(env.OLLAMA_URL, env.OLLAMA_MODEL));

/** Builds every repository and service once and wires their dependencies. */
export function createContainer({ analyzer = createAnalyzer() }: ContainerOptions = {}) {
  const userRepository = new UserRepository();
  const movieRepository = new MovieRepository();
  const reviewRepository = new ReviewRepository();

  const movieService = new MovieService(movieRepository, reviewRepository, userRepository);

  const analysisService = new AnalysisService(reviewRepository, movieService, analyzer);

  return {
    repositories: { users: userRepository, movies: movieRepository, reviews: reviewRepository },
    services: {
      auth: new AuthService(userRepository),
      users: new UserService(userRepository, reviewRepository, movieService),
      movies: movieService,
      analysis: analysisService,
      reviews: new ReviewService(reviewRepository, movieService, userRepository, analysisService),
    },
  };
}

export type Container = ReturnType<typeof createContainer>;
