import type { Request, Response } from 'express';
import { parse } from '../lib/validate';
import type { RevisionService } from '../services/revision.service';
import { listRevisionsQuery, revisionParams } from '../validators/revision.validator';

export function createRevisionController(revisionService: RevisionService) {
  return {
    list(req: Request<{ pageId: string }>, res: Response) {
      const { before } = parse(listRevisionsQuery, req.query);
      res.json(revisionService.list(req.params.pageId, { before }));
    },

    undo(req: Request, res: Response) {
      const { pageId, revisionId } = parse(revisionParams, req.params);
      res.json(revisionService.undo(pageId, revisionId));
    },

    restore(req: Request, res: Response) {
      const { pageId, revisionId } = parse(revisionParams, req.params);
      res.json(revisionService.restore(pageId, revisionId));
    },
  };
}

export type RevisionController = ReturnType<typeof createRevisionController>;
