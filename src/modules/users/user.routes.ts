import type { Router } from 'express';
import { mountCrud } from '../../core/crud/createCrudRouter';
import { updateUserSchema, UserEntity } from './user.schemas';
import type { UserService } from './user.service';

const adminOnly = ['admin'] as const;

export function registerUserRoutes(api: Router, service: UserService) {
  // Users are created through /auth/register, so 'create' is not exposed here.
  mountCrud(api, '/users', {
    service,
    actions: ['list', 'get', 'update', 'remove'],
    access: { list: adminOnly, get: adminOnly, update: adminOnly, remove: adminOnly },
    schemas: { update: updateUserSchema, entity: UserEntity },
    list: {
      filterable: { role: 'string' },
      searchable: ['username', 'email'],
      sortable: ['username', 'email', 'createdAt'],
      defaultSort: '-createdAt',
    },
    docs: { tag: 'Users', resourceName: 'user' },
  });
}
