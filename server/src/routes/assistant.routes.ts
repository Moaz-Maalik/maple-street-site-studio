import { Router } from 'express';
import type { AssistantController } from '../controllers/assistant.controller';

export function assistantRoutes(controller: AssistantController): Router {
  const router = Router();
  /** The latest messages, 50 at a time. `?before=<message id>` gets the earlier ones. */
  router.get('/:pageId/messages', controller.listMessages);
  router.post('/:pageId/chat', controller.chat);
  return router;
}
