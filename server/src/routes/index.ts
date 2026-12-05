import { Router } from 'express';
import { createAssistantController } from '../controllers/assistant.controller';
import { createPageController } from '../controllers/page.controller';
import { createRevisionController } from '../controllers/revision.controller';
import { HttpError } from '../lib/errors';
import type { Services } from '../services';
import { assistantRoutes } from './assistant.routes';
import { pageRoutes } from './page.routes';
import { revisionRoutes } from './revision.routes';

/** Everything under /api. */
export function apiRoutes(services: Services): Router {
  const router = Router();
  router.use('/pages', pageRoutes(createPageController(services.pageService)));
  router.use('/pages', revisionRoutes(createRevisionController(services.revisionService)));
  router.use('/pages', assistantRoutes(createAssistantController(services.assistantService)));
  router.use((_req, _res, next) => next(new HttpError(404, 'not_found', 'No such API route')));
  return router;
}
