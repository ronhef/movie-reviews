import { env } from './config/env';
import type { LlmClient } from './core/llm/LlmClient';
import { OllamaClient } from './core/llm/OllamaClient';
import { AnalysisService } from './modules/analysis/analysisService';
import type { ReviewAnalyzer } from './modules/analysis/analyzer';
import { analyzers } from './modules/analysis/analyzers';
import { AuthService } from './modules/auth/auth.service';
import { MovieRepository, MovieService } from './modules/movies/movie.service';
import { QuestionService } from './modules/questions/questionService';
import { retrievers, type Retriever } from './modules/questions/retriever';
import { ReviewRepository } from './modules/reviews/review.repository';
import { ReviewService } from './modules/reviews/review.service';
import { UserRepository } from './modules/users/user.repository';
import { UserService } from './modules/users/user.service';

export interface ContainerOptions {
  /** Defaults to Ollama. Tests pass a fake. */
  llm?: LlmClient;
  /** Defaults to the one chosen by the ANALYZER env var. */
  analyzer?: ReviewAnalyzer;
  /** Defaults to the one chosen by the RETRIEVER env var. */
  retriever?: Retriever;
}

/** Builds every repository and service once and wires their dependencies. */
export function createContainer({
  llm = new OllamaClient(env.OLLAMA_URL, env.OLLAMA_MODEL),
  analyzer = analyzers[env.ANALYZER](llm),
  retriever = retrievers[env.RETRIEVER](),
}: ContainerOptions = {}) {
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
      questions: new QuestionService(movieRepository, retriever, llm),
    },
  };
}

export type Container = ReturnType<typeof createContainer>;
