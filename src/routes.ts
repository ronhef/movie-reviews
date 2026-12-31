import { Router } from 'express';
import type { Container } from './container';
import { registerAuthRoutes } from './modules/auth/auth.routes';
import { registerMovieRoutes } from './modules/movies/movie.routes';
import { registerQuestionRoutes } from './modules/questions/question.routes';
import { registerReviewRoutes } from './modules/reviews/review.routes';
import { registerUserRoutes } from './modules/users/user.routes';

export function createApiRouter({ services, repositories }: Container): Router {
  const api = Router();
  registerAuthRoutes(api, services.auth, services.users);
  registerUserRoutes(api, services.users);
  registerMovieRoutes(api, services.movies);
  registerReviewRoutes(api, services.reviews, repositories.movies);
  registerQuestionRoutes(api, services.questions);
  return api;
}
