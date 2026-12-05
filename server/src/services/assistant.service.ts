/**
 * The chat: runs one assistant turn and saves it.
 *
 * The whole turn is saved as ONE revision (one Undo). Its ops are re-applied to
 * the latest page, so edits the owner made while the model was thinking are kept.
 * The edits and the reply are saved together, so a turn is never half-saved.
 */
import {
  ValidationError,
  type ChatMessageDTO,
  type ChatResponse,
  type CommitResponse,
  type Paginated,
  type RevisionDTO,
} from '@site-studio/shared';
import { describeModelError } from '../ai/openai.client';
import { runAssistant, type CreateResponse, type HistoryTurn } from '../ai/tool-loop';
import { transaction, type Db } from '../db/connection';
import { conflict, HttpError } from '../lib/errors';
import type { Log } from '../lib/logger';
import type { Models } from '../models';
import type { Message } from '../models/message.model';
import type { PageService } from './page.service';
import type { RevisionService } from './revision.service';

/** How many earlier messages the model sees. */
const HISTORY_TURNS = 10;
export const MESSAGES_PAGE_SIZE = 50;
/** Saved as the reply when the model call fails, so her message isn't left unanswered. */
const FAILED_REPLY = 'Sorry, I couldn’t make that change because something went wrong on my side. Nothing on your page was changed. Please try again.';

interface Deps {
  db: Db;
  models: Pick<Models, 'messages' | 'unsupportedRequests'>;
  pageService: PageService;
  revisionService: RevisionService;
  /** null when no API key is set: the chat is off, manual editing still works. */
  createResponse: CreateResponse | null;
  log: Log;
}

export function createAssistantService({ db, models, pageService, revisionService, createResponse, log }: Deps) {
  const { messages, unsupportedRequests } = models;
  /** Pages with an assistant turn in progress. One at a time per page. */
  const busyPages = new Set<string>();

  /** The latest messages in chat order, 50 at a time. `before` (a message id) gets the earlier ones. */
  function listMessages(
    pageId: string,
    { before, limit = MESSAGES_PAGE_SIZE }: { before?: number; limit?: number } = {},
  ): Paginated<ChatMessageDTO> {
    pageService.get(pageId); // 404 for an unknown page
    // One extra row says whether there are earlier messages. In chat order, it's the first.
    const rows = messages.listRecent(pageId, { before, limit: limit + 1 });
    const items = rows.slice(-limit);
    return { items: withChanges(pageId, items), nextBefore: rows.length > limit ? items[0]!.id : null };
  }

  /**
   * One assistant turn. `requestId` is the request's Idempotency-Key: if a turn with
   * that key already completed (her browser didn't get the response and sent it again),
   * that turn is returned instead of being run, and applied, a second time.
   */
  async function chat(pageId: string, message: string, { requestId }: { requestId?: string } = {}): Promise<ChatResponse> {
    if (!createResponse) {
      throw new HttpError(503, 'assistant_unavailable', 'The assistant is off. Add OPENAI_API_KEY to .env and restart.');
    }
    const completed = requestId ? completedTurn(pageId, requestId, message) : null;
    if (completed) return completed;
    if (busyPages.has(pageId)) {
      throw new HttpError(429, 'busy', 'The assistant is still working on your last request.');
    }
    const page = pageService.get(pageId);

    busyPages.add(pageId);
    try {
      // History first, so the model doesn't see her new message twice.
      const history = recentHistory(pageId);
      // Save her message before calling the model, so it's kept even if the turn fails.
      const mine = messages.insert(pageId, { role: 'user', text: message });

      let result;
      try {
        result = await runAssistant(createResponse, { businessName: page.name, doc: page.doc, history, message });
      } catch (error) {
        log('assistant call failed', error);
        // A reply in the chat says what happened (the toast gives the exact reason). It isn't
        // linked to the request, so retrying the same request runs the turn again.
        messages.insert(pageId, { role: 'assistant', text: FAILED_REPLY, replyToId: mine.id });
        throw new HttpError(502, 'assistant_failed', describeModelError(error));
      }

      return transaction(db, () => {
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
        const answer = messages.insert(pageId, {
          role: 'assistant',
          text: reply,
          revisionId: saved.revision?.id,
          replyToId: mine.id,
          requestId,
        });

        return {
          page: saved.page,
          revision: saved.revision,
          // Only this turn's two messages: the client adds them to the chat it already has.
          newMessages: [toDTO(mine, null), toDTO(answer, saved.revision)],
        };
      });
    } finally {
      busyPages.delete(pageId);
    }
  }

  /** The saved result of the turn that completed with this Idempotency-Key, if any. */
  function completedTurn(pageId: string, requestId: string, message: string): ChatResponse | null {
    const answer = messages.findByRequestId(pageId, requestId);
    if (!answer) return null;
    const mine = messages.findById(pageId, answer.replyToId!)!;
    if (mine.text !== message) throw conflict('This request was already sent with a different message.');
    const [mineDTO, answerDTO] = withChanges(pageId, [mine, answer]);
    return { page: pageService.get(pageId), revision: answerDTO!.change, newMessages: [mineDTO!, answerDTO!] };
  }

  /** Earlier messages for the model. Assistant replies also say what they changed. */
  function recentHistory(pageId: string): HistoryTurn[] {
    return withChanges(pageId, messages.listRecent(pageId, { limit: HISTORY_TURNS })).map((message) => ({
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
    return list.map((message) => toDTO(message, (message.revisionId && changes.get(message.revisionId)) || null));
  }

  function toDTO(message: Message, change: RevisionDTO | null): ChatMessageDTO {
    return { id: message.id, role: message.role, text: message.text, createdAt: message.createdAt, change };
  }

  return { listMessages, chat };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
