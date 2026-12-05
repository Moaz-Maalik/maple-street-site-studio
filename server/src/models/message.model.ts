import type { Db } from '../db/connection';

type Role = 'user' | 'assistant';

interface MessageRow {
  id: number;
  role: Role;
  text: string;
  revision_id: number | null;
  reply_to_id: number | null;
  created_at: string;
}

export interface Message {
  id: number;
  role: Role;
  text: string;
  /** The change this assistant reply made, if any. */
  revisionId: number | null;
  /** On an assistant reply: the message it answers. */
  replyToId: number | null;
  createdAt: string;
}

export interface NewMessage {
  role: Role;
  text: string;
  revisionId?: number | null;
  replyToId?: number | null;
  /** The Idempotency-Key of the chat request this reply completes. */
  requestId?: string | null;
}

export function createMessageModel(db: Db) {
  return {
    insert(pageId: string, message: NewMessage): Message {
      const saved: Omit<Message, 'id'> = {
        role: message.role,
        text: message.text,
        revisionId: message.revisionId ?? null,
        replyToId: message.replyToId ?? null,
        createdAt: new Date().toISOString(),
      };
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO chat_messages (page_id, role, text, revision_id, reply_to_id, request_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(pageId, saved.role, saved.text, saved.revisionId, saved.replyToId, message.requestId ?? null, saved.createdAt);
      return { id: Number(lastInsertRowid), ...saved };
    },

    findById(pageId: string, id: number): Message | undefined {
      const row = db.prepare('SELECT * FROM chat_messages WHERE page_id = ? AND id = ?').get(pageId, id) as
        | MessageRow
        | undefined;
      return row && toMessage(row);
    },

    findByRequestId(pageId: string, requestId: string): Message | undefined {
      const row = db.prepare('SELECT * FROM chat_messages WHERE page_id = ? AND request_id = ?').get(pageId, requestId) as
        | MessageRow
        | undefined;
      return row && toMessage(row);
    },

    /**
     * The latest `limit` messages, in chat order (oldest first).
     * Pass the oldest id you already have as `before` to get the messages before it.
     */
    listRecent(pageId: string, { before, limit }: { before?: number; limit: number }): Message[] {
      const rows = db
        .prepare(
          `SELECT * FROM (SELECT * FROM chat_messages WHERE page_id = ? AND id < ? ORDER BY id DESC LIMIT ?)
           ORDER BY id ASC`,
        )
        .all(pageId, before ?? Number.MAX_SAFE_INTEGER, limit) as unknown as MessageRow[];
      return rows.map(toMessage);
    },
  };
}

export type MessageModel = ReturnType<typeof createMessageModel>;

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    role: row.role,
    text: row.text,
    revisionId: row.revision_id,
    replyToId: row.reply_to_id,
    createdAt: row.created_at,
  };
}
