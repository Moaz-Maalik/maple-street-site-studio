import type { Request, Response } from 'express';
import { parse } from '../lib/validate';
import type { AssistantService } from '../services/assistant.service';
import { chatBody, chatHeaders, listMessagesQuery } from '../validators/assistant.validator';

type PageRequest = Request<{ pageId: string }>;

export function createAssistantController(assistantService: AssistantService) {
  return {
    listMessages(req: PageRequest, res: Response) {
      const { before } = parse(listMessagesQuery, req.query);
      res.json(assistantService.listMessages(req.params.pageId, { before }));
    },

    async chat(req: PageRequest, res: Response) {
      const { message } = parse(chatBody, req.body);
      const { 'idempotency-key': requestId } = parse(chatHeaders, req.headers);
      res.json(await assistantService.chat(req.params.pageId, message, { requestId }));
    },
  };
}

export type AssistantController = ReturnType<typeof createAssistantController>;
