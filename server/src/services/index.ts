import type { CreateResponse } from '../ai/tool-loop';
import type { Db } from '../db/connection';
import type { Log } from '../lib/logger';
import { createModels } from '../models';
import { createAssistantService } from './assistant.service';
import { createPageService } from './page.service';
import { createRevisionService } from './revision.service';

interface Deps {
  db: Db;
  /** null when no API key is set. */
  createResponse: CreateResponse | null;
  log: Log;
}

/** Builds the models and the services that use them. */
export function createServices({ db, createResponse, log }: Deps) {
  const models = createModels(db);
  const pageService = createPageService({ db, models });
  const revisionService = createRevisionService({ models, pageService });
  const assistantService = createAssistantService({ db, models, pageService, revisionService, createResponse, log });
  return { pageService, revisionService, assistantService };
}

export type Services = ReturnType<typeof createServices>;
