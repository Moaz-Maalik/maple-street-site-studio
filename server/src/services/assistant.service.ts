/**
 * The chat: runs one assistant turn and saves it.
 *
 * The whole turn is saved as ONE revision (one Undo). Its ops are re-applied to
 * the latest page, so edits the owner made while the model was thinking are kept.
 */
import { ValidationError, type ChatMessageDTO, type ChatResponse, type CommitResponse } from '@site-studio/shared';
import { describeModelError } from '../ai/openai.client';
import { runAssistant, type CreateResponse, type HistoryTurn } from '../ai/tool-loop';
import { HttpError } from '../lib/errors';
import type { Log } from '../lib/logger';
import type { Models } from '../models';
import type { Message } from '../models/message.model';
import type { PageService } from './page.service';
import type { RevisionService } from './revision.service';

/** How many earlier messages the model sees. */
const HISTORY_TURNS = 10;
/** How many messages the chat panel shows. */
const MESSAGES_SHOWN = 200;

interface Deps {
  models: Pick<Models, 'messages' | 'unsupportedRequests'>;
  pageService: PageService;
  revisionService: RevisionService;
  /** null when no API key is set: the chat is off, manual editing still works. */
  createResponse: CreateResponse | null;
  log: Log;
}

export function createAssistantService({ models, pageService, revisionService, createResponse, log }: Deps) {
  const { messages, unsupportedRequests } = models;
  /** Pages with an assistant turn in progress. One at a time per page. */
  const busyPages = new Set<string>();

  function listMessages(pageId: string): ChatMessageDTO[] {
    pageService.get(pageId); // 404 for an unknown page
    return withChanges(pageId, messages.listRecent(pageId, MESSAGES_SHOWN));
  }

  async function chat(pageId: string, message: string): Promise<ChatResponse> {
    if (!createResponse) {
      throw new HttpError(503, 'assistant_unavailable', 'The assistant is off. Add OPENAI_API_KEY to .env and restart.');
    }
    if (busyPages.has(pageId)) {
      throw new HttpError(429, 'busy', 'The assistant is still working on your last request.');
    }
    const page = pageService.get(pageId);

    busyPages.add(pageId);
    try {
      let result;
      try {
        result = await runAssistant(createResponse, {
          businessName: page.name,
          doc: page.doc,
          history: recentHistory(pageId),
          message,
        });
      } catch (error) {
        log('assistant call failed', error);
        throw new HttpError(502, 'assistant_failed', describeModelError(error));
      }

      let reply = result.reply;
      let saved: CommitResponse = { page: pageService.get(pageId), revision: null };
      if (result.ops.length) {
        try {
          saved = pageService.applyOps(pageId, result.ops, 'assistant');
        } catch (error) {
          if (!(error instanceof ValidationError)) throw error;
          reply = 'Your page changed while I was working, so I didn’t apply my edits. Please ask me again.';
        }
      }

      for (const request of result.unsupported) unsupportedRequests.insert(pageId, request);
      messages.insert(pageId, { role: 'user', text: message });
      messages.insert(pageId, { role: 'assistant', text: reply, revisionId: saved.revision?.id });

      return { page: saved.page, revision: saved.revision, messages: listMessages(pageId) };
    } finally {
      busyPages.delete(pageId);
    }
  }

  /** Earlier messages for the model. Assistant replies also say what they changed. */
  function recentHistory(pageId: string): HistoryTurn[] {
    return withChanges(pageId, messages.listRecent(pageId, HISTORY_TURNS)).map((message) => ({
      role: message.role,
      text: message.change ? `${message.text}\n(Changes made: ${message.change.summary})` : message.text,
    }));
  }

  /** Attaches each message's change, loading all of them in one batch (not one query per message). */
  function withChanges(pageId: string, list: Message[]): ChatMessageDTO[] {
    const changes = revisionService.getMany(
      pageId,
      list.flatMap((message) => (message.revisionId ? [message.revisionId] : [])),
    );
    return list.map((message) => ({
      id: message.id,
      role: message.role,
      text: message.text,
      createdAt: message.createdAt,
      change: (message.revisionId && changes.get(message.revisionId)) || null,
    }));
  }

  return { listMessages, chat };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
