import { Router } from 'express';
import { authenticate } from '../../core/middlewares/auth';
import { validateBody } from '../../core/middlewares/validate';
import { errorResponses, registry, security, z } from '../../core/docs/openapi';
import { UserEntity } from '../users/user.schemas';
import { AuthResponse, loginSchema, registerSchema } from './auth.schemas';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

export function registerAuthRoutes(api: Router, service: AuthService) {
  const controller = new AuthController(service);
  const router = Router();

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.get('/me', authenticate, controller.me);
  api.use('/auth', router);

  const json = (schema: z.ZodType) => ({ 'application/json': { schema } });
  registry.registerPath({
    method: 'post',
    path: '/auth/register',
    tags: ['Auth'],
    summary: 'Create an account',
    request: { body: { content: json(registerSchema) } },
    responses: {
      201: { description: 'Registered', content: json(AuthResponse) },
      ...errorResponses([400, 409, 429]),
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/auth/login',
    tags: ['Auth'],
    summary: 'Log in and get a JWT',
    request: { body: { content: json(loginSchema) } },
    responses: {
      200: { description: 'Logged in', content: json(AuthResponse) },
      ...errorResponses([400, 401, 429]),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/auth/me',
    tags: ['Auth'],
    summary: 'Current user',
    security,
    responses: {
      200: { description: 'Current user', content: json(z.object({ data: UserEntity })) },
      ...errorResponses([401]),
    },
  });
}
