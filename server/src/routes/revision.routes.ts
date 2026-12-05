import { Router } from 'express';
import type { RevisionController } from '../controllers/revision.controller';

export function revisionRoutes(controller: RevisionController): Router {
  const router = Router();
  /** Newest first, 50 at a time. `?before=<version>` gets the next (older) page. */
  router.get('/:pageId/revisions', controller.list);
  router.post('/:pageId/revisions/:revisionId/undo', controller.undo);
  router.post('/:pageId/revisions/:revisionId/restore', controller.restore);
  return router;
}
