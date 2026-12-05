import { Router } from 'express';
import type { PageController } from '../controllers/page.controller';

export function pageRoutes(controller: PageController): Router {
  const router = Router();
  router.get('/:pageId', controller.get);
  /** Manual edits: a batch of ops applied to the latest version of the page. */
  router.post('/:pageId/ops', controller.applyOps);
  return router;
}
