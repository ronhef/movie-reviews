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
  const docs = {
    tag: 'Reviews',
    resourceName: 'review',
    notes: {
      create: {
        description:
          'Updates the average rating of the movie and starts the analysis of the text, which appears later in `analysis`. One review per user per movie. A movie with a future release year cannot be reviewed yet (409).',
        errors: { 409: 'You have already reviewed this movie' },
      },
      update: {
        description:
          'Send only the fields to change. Updates the average rating of the movie. A new `text` is analyzed again.',
      },
      remove: { description: 'Updates the average rating of the movie.' },
    },
  };

  // Reviews of one movie: GET / POST /movies/:movieId/reviews
  mountCrud(api, '/movies/:movieId/reviews', {
    service,
    actions: ['list', 'create'],
    schemas,
    // The movie comes from the path here, so it isn't a filter
    list: { ...listConfig, filterable: { user: 'objectId', rating: 'number' } },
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
    // An admin may delete a review, but not rewrite what a user said under their name
    access: { update: 'ownerOnly' },
    schemas,
    list: listConfig,
    docs,
  });
}
