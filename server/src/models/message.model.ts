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
    insert(pageId: string, message: { role: Role; text: string; revisionId?: number | null }): number {
      const { lastInsertRowid } = db
        .prepare('INSERT INTO chat_messages (page_id, role, text, revision_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(pageId, message.role, message.text, message.revisionId ?? null, new Date().toISOString());
      return Number(lastInsertRowid);
    },

    /** The most recent `limit` messages, oldest first. */
    listRecent(pageId: string, limit: number): Message[] {
      const rows = db
        .prepare(
          'SELECT * FROM (SELECT * FROM chat_messages WHERE page_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC',
        )
        .all(pageId, limit) as unknown as MessageRow[];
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
