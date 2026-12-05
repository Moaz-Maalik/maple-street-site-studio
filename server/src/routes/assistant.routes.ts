import { Router } from 'express';
import type { AssistantController } from '../controllers/assistant.controller';

export function assistantRoutes(controller: AssistantController): Router {
  const router = Router();
  router.get('/:pageId/messages', controller.listMessages);
  router.post('/:pageId/chat', controller.chat);
  return router;
}
