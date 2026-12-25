import { Router } from 'express';
import { authenticate } from '../../core/middlewares/auth';
import { validateBody } from '../../core/middlewares/validate';
import {
  BODY_ERRORS,
  errorResponses,
  registry,
  security,
  validationExample,
  z,
} from '../../core/docs/openapi';
import { UserEntity } from '../users/user.schemas';
import type { UserService } from '../users/user.service';
import { AuthResponse, loginSchema, registerSchema } from './auth.schemas';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

export function registerAuthRoutes(api: Router, service: AuthService, users: UserService) {
  const controller = new AuthController(service, users);
  const router = Router();

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.get('/me', authenticate, controller.me);
  router.delete('/me', authenticate, controller.removeMe);
  api.use('/auth', router);

  const json = (schema: z.ZodType) => ({ 'application/json': { schema } });
  registry.registerPath({
    method: 'post',
    path: '/auth/register',
    tags: ['Auth'],
    summary: 'Create an account',
    description:
      'The new account always has the role `user`. Returns a token, so there is no need to log in after registering.',
    request: { body: { required: true, content: json(registerSchema) } },
    responses: {
      201: { description: 'Registered', content: json(AuthResponse) },
      ...errorResponses([...BODY_ERRORS, 409, 429], {
        400: validationExample('email'),
        409: 'Email is already registered',
      }),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/login',
    tags: ['Auth'],
    summary: 'Log in and get a JWT',
    description:
      'Paste the `token` from the response into **Authorize** to use the protected routes.',
    request: { body: { required: true, content: json(loginSchema) } },
    responses: {
      200: { description: 'Logged in', content: json(AuthResponse) },
      ...errorResponses([...BODY_ERRORS, 401, 429], {
        400: validationExample('password'),
        401: 'Invalid email or password',
      }),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/auth/me',
    tags: ['Auth'],
    summary: 'Current user',
    description: 'The user the token belongs to. Requires login.',
    security,
    responses: {
      200: { description: 'Current user', content: json(z.object({ data: UserEntity })) },
      ...errorResponses([401]),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/auth/me',
    tags: ['Auth'],
    summary: 'Delete your own account',
    description:
      'Also deletes your reviews and updates the ratings. Movies you added stay. Cannot be undone. Admins cannot delete themselves. Requires login.',
    security,
    responses: {
      204: { description: 'Deleted' },
      ...errorResponses([401, 403], { 403: 'Admins cannot delete their own account' }),
    },
  });
}
