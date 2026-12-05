import type { Db } from '../db/connection';
import { createMessageModel } from './message.model';
import { createPageModel } from './page.model';
import { createRevisionModel } from './revision.model';
import { createUnsupportedRequestModel } from './unsupported-request.model';

export function createModels(db: Db) {
  return {
    pages: createPageModel(db),
    revisions: createRevisionModel(db),
    messages: createMessageModel(db),
    unsupportedRequests: createUnsupportedRequestModel(db),
  };
}

export type Models = ReturnType<typeof createModels>;
