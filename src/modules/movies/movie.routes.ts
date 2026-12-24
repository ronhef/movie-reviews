import type { Router } from 'express';
import { mountCrud } from '../../core/crud/createCrudRouter';
import { createMovieSchema, MovieEntity, updateMovieSchema } from './movie.schemas';
import { DUPLICATE_MESSAGE, type MovieService } from './movie.service';

export function registerMovieRoutes(api: Router, service: MovieService) {
  // Default access: anyone can read, logged-in users create, owner/admin edit and delete.
  mountCrud(api, '/movies', {
    service,
    schemas: { create: createMovieSchema, update: updateMovieSchema, entity: MovieEntity },
    list: {
      filterable: {
        genres: 'string',
        releaseYear: 'number',
        director: 'string',
        actors: 'string',
        createdBy: 'objectId',
      },
      searchable: ['title', 'description', 'director', 'actors'],
      sortable: ['title', 'releaseYear', 'avgRating', 'reviewsCount', 'createdAt'],
      defaultSort: '-createdAt',
    },
    docs: {
      tag: 'Movies',
      resourceName: 'movie',
      notes: {
        create: {
          description: 'The logged-in user becomes the creator.',
          errors: { 409: DUPLICATE_MESSAGE },
        },
        update: {
          description: 'Send only the fields to change.',
          errors: { 409: DUPLICATE_MESSAGE },
        },
        remove: { description: 'Also deletes the reviews of the movie.' },
      },
    },
  });
}
