import type { Request, Response } from 'express';
import { parse } from '../lib/validate';
import type { PageService } from '../services/page.service';
import { applyOpsBody } from '../validators/page.validator';

type PageRequest = Request<{ pageId: string }>;

export function createPageController(pageService: PageService) {
  return {
    get(req: PageRequest, res: Response) {
      res.json(pageService.get(req.params.pageId));
    },

    applyOps(req: PageRequest, res: Response) {
      const { ops } = parse(applyOpsBody, req.body);
      res.json(pageService.applyOps(req.params.pageId, ops));
    },
  };
}

export type PageController = ReturnType<typeof createPageController>;
