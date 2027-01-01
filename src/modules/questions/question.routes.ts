import { Router } from 'express';
import {
  BODY_ERRORS,
  errorResponses,
  registry,
  security,
  validationExample,
  z,
} from '../../core/docs/openapi';
import { authenticate } from '../../core/middlewares/auth';
import { validateBody } from '../../core/middlewares/validate';
import { AnswerEntity, askSchema } from './question.schemas';
import type { QuestionService } from './questionService';

export function registerQuestionRoutes(api: Router, service: QuestionService) {
  const router = Router();
  router.post('/', authenticate, validateBody(askSchema), async (req, res) => {
    res.json({ data: await service.ask(req.body.question) });
  });
  api.use('/questions', router);

  const json = (schema: z.ZodType) => ({ 'application/json': { schema } });
  registry.registerPath({
    method: 'post',
    path: '/questions',
    tags: ['Questions'],
    summary: 'Ask a question about the movies',
    description:
      'In English or in Hebrew. Each question stands alone. When there is not enough information, `hasAnswer` is `false`. Up to 10 questions a minute. Requires login.',
    security,
    request: { body: { required: true, content: json(askSchema) } },
    responses: {
      200: { description: 'The answer', content: json(z.object({ data: AnswerEntity })) },
      ...errorResponses([...BODY_ERRORS, 401, 429, 503], { 400: validationExample('question') }),
    },
  });
}
