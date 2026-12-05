import type { Db } from '../db/connection';

type Role = 'user' | 'assistant';

interface MessageRow {
  id: number;
  role: Role;
  text: string;
  revision_id: number | null;
  created_at: string;
}

export interface Message {
  id: number;
  role: Role;
  text: string;
  /** The change this assistant reply made, if any. */
  revisionId: number | null;
  createdAt: string;
}

export function createMessageModel(db: Db) {
  return {
    insert(pageId: string, message: { role: Role; text: string; revisionId?: number | null }): Message {
      const saved = {
        role: message.role,
        text: message.text,
        revisionId: message.revisionId ?? null,
        createdAt: new Date().toISOString(),
      };
      const { lastInsertRowid } = db
        .prepare('INSERT INTO chat_messages (page_id, role, text, revision_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(pageId, saved.role, saved.text, saved.revisionId, saved.createdAt);
      return { id: Number(lastInsertRowid), ...saved };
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
      return rows.map((row) => ({
        id: row.id,
        role: row.role,
        text: row.text,
        revisionId: row.revision_id,
        createdAt: row.created_at,
      }));
    },
  };
}

export type MessageModel = ReturnType<typeof createMessageModel>;
