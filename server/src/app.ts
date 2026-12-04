import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  ValidationError,
  applyOps,
  formatIssues,
  opSchema,
  type ApiErrorBody,
  type ChatResponse,
  type CommitResponse,
} from '@site-studio/shared';
import { runAssistant, type CreateResponse, type HistoryTurn } from './ai/assistant';
import { describeModelError } from './ai/openai';
import { HttpError, badRequest } from './errors';
import type { PageStore } from './store';

export interface AppDeps {
  store: PageStore;
  /** null when no API key is configured: manual editing still works. */
  createResponse: CreateResponse | null;
  clientDist?: string;
  log?: (message: string, extra?: unknown) => void;
}

const MAX_MESSAGE_LENGTH = 1000;
const HISTORY_TURNS = 10;

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw badRequest(formatIssues(result.error));
  return result.data;
}

function revisionId(req: Request): number {
  const id = Number(req.params.revisionId);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid change id');
  return id;
}

export function createApp(deps: AppDeps) {
  const { store } = deps;
  const log = deps.log ?? (() => {});
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  /** One assistant turn at a time per page. */
  const busyPages = new Set<string>();

  const api = express.Router();

  api.get('/pages/:pageId', (req, res) => {
    res.json(store.getPage(req.params.pageId));
  });

  /** Manual edits: a batch of ops, re-applied on the latest version of the page. */
  api.post('/pages/:pageId/ops', (req, res) => {
    const { ops } = parseBody(z.object({ ops: z.array(opSchema).min(1).max(50) }), req.body);
    const result = store.commit(req.params.pageId, {
      source: 'manual',
      build: (current) => applyOps(current, ops),
    });
    const body: CommitResponse = result;
    res.json(body);
  });

  /** History, newest first, 50 at a time. `?before=<version>` gets the next (older) page. */
  api.get('/pages/:pageId/revisions', (req, res) => {
    const { before } = parseBody(z.object({ before: z.coerce.number().int().positive().optional() }), req.query);
    store.getPage(req.params.pageId);
    res.json(store.listRevisions(req.params.pageId, { before }));
  });

  api.post('/pages/:pageId/revisions/:revisionId/undo', (req, res) => {
    const body: CommitResponse = store.undo(req.params.pageId, revisionId(req));
    res.json(body);
  });

  api.post('/pages/:pageId/revisions/:revisionId/restore', (req, res) => {
    const body: CommitResponse = store.restore(req.params.pageId, revisionId(req));
    res.json(body);
  });

  api.get('/pages/:pageId/messages', (req, res) => {
    store.getPage(req.params.pageId);
    res.json(store.listMessages(req.params.pageId));
  });

  api.post('/pages/:pageId/chat', async (req, res) => {
    const pageId = req.params.pageId;
    const { message } = parseBody(
      z.object({ message: z.string().trim().min(1, 'Type a message first').max(MAX_MESSAGE_LENGTH) }),
      req.body,
    );
    if (!deps.createResponse) {
      throw new HttpError(503, 'assistant_unavailable', 'The assistant is off. Add OPENAI_API_KEY to .env and restart.');
    }
    if (busyPages.has(pageId)) {
      throw new HttpError(429, 'busy', 'The assistant is still working on your last request.');
    }

    const page = store.getPage(pageId);
    busyPages.add(pageId);
    try {
      const history: HistoryTurn[] = store
        .listMessages(pageId, HISTORY_TURNS)
        .map((m) => ({
          role: m.role,
          text: m.change && m.role === 'assistant' ? `${m.text}\n(Changes made: ${m.change.summary})` : m.text,
        }));

      let result;
      try {
        result = await runAssistant(deps.createResponse, { businessName: page.name, doc: page.doc, history, message });
      } catch (error) {
        log('assistant call failed', error);
        throw new HttpError(502, 'assistant_failed', describeModelError(error));
      }

      // Commit the whole turn as one revision, re-applying its ops onto the
      // latest page in case it changed while the model was thinking.
      let reply = result.reply;
      let revision = null;
      let latest = store.getPage(pageId);
      if (result.ops.length) {
        try {
          const committed = store.commit(pageId, {
            source: 'assistant',
            build: (current) => applyOps(current, result.ops),
          });
          latest = committed.page;
          revision = committed.revision;
        } catch (error) {
          if (!(error instanceof ValidationError)) throw error;
          reply = 'Your page changed while I was working, so I didn’t apply my edits. Please ask me again.';
        }
      }

      for (const request of result.unsupported) store.addUnsupportedRequest(pageId, request);
      store.addMessage(pageId, 'user', message);
      store.addMessage(pageId, 'assistant', reply, revision?.id ?? null);

      const body: ChatResponse = { page: latest, revision, messages: store.listMessages(pageId) };
      res.json(body);
    } finally {
      busyPages.delete(pageId);
    }
  });

  api.use((_req, _res, next) => next(new HttpError(404, 'not_found', 'No such API route')));
  app.use('/api', api);

  // Serve the built React app (npm start). In dev, Vite serves it instead.
  if (deps.clientDist && fs.existsSync(path.join(deps.clientDist, 'index.html'))) {
    app.use(express.static(deps.clientDist));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(deps.clientDist!, 'index.html')));
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    let status = 500;
    let body: ApiErrorBody = { error: 'Something went wrong on our side.', code: 'internal' };
    if (error instanceof HttpError) {
      status = error.status;
      body = { error: error.message, code: error.code };
    } else if (error instanceof ValidationError) {
      status = 422;
      body = { error: error.message, code: 'validation' };
    } else if (error instanceof SyntaxError && 'body' in error) {
      status = 400;
      body = { error: 'Request body is not valid JSON', code: 'bad_request' };
    } else {
      log('unhandled error', error);
    }
    res.status(status).json(body);
  });

  return app;
}
