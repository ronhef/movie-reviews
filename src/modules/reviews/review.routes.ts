import type { Router } from 'express';
import { mountCrud } from '../../core/crud/createCrudRouter';
import type { ListQueryConfig } from '../../core/query/listQuery';
import type { MovieRepository } from '../movies/movie.service';
import { createReviewSchema, ReviewEntity, updateReviewSchema } from './review.schemas';
import type { ReviewService } from './review.service';

const listConfig: ListQueryConfig = {
  filterable: { user: 'objectId', movie: 'objectId', rating: 'number' },
  searchable: ['text'],
  sortable: ['rating', 'createdAt'],
  defaultSort: '-createdAt',
};

export function registerReviewRoutes(api: Router, service: ReviewService, movies: MovieRepository) {
  const schemas = { create: createReviewSchema, update: updateReviewSchema, entity: ReviewEntity };
  const docs = { tag: 'Reviews', resourceName: 'review' };

  // Reviews of one movie: GET / POST /movies/:movieId/reviews
  mountCrud(api, '/movies/:movieId/reviews', {
    service,
    actions: ['list', 'create'],
    schemas,
    list: listConfig,
    parent: {
      param: 'movieId',
      field: 'movie',
      name: 'Movie',
      exists: (id) => movies.exists({ _id: id }),
    },
    docs,
  });

  // A single review, and a global list (?user=<id> gives one user's reviews)
  mountCrud(api, '/reviews', {
    service,
    actions: ['list', 'get', 'update', 'remove'],
    schemas,
    list: listConfig,
    docs,
  });
}
