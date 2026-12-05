import type { Db } from '../db/connection';

interface UnsupportedRequestRow {
  id: number;
  request: string;
  created_at: string;
}

/** Things owners asked the assistant for that the page can't do yet. */
export interface UnsupportedRequest {
  id: number;
  request: string;
  createdAt: string;
}

export function createUnsupportedRequestModel(db: Db) {
  return {
    insert(pageId: string, request: string): void {
      db.prepare('INSERT INTO unsupported_requests (page_id, request, created_at) VALUES (?, ?, ?)').run(
        pageId,
        request,
        new Date().toISOString(),
      );
    },

    listByPage(pageId: string): UnsupportedRequest[] {
      const rows = db
        .prepare('SELECT id, request, created_at FROM unsupported_requests WHERE page_id = ? ORDER BY id DESC')
        .all(pageId) as unknown as UnsupportedRequestRow[];
      return rows.map((row) => ({ id: row.id, request: row.request, createdAt: row.created_at }));
    },
  };
}

export type UnsupportedRequestModel = ReturnType<typeof createUnsupportedRequestModel>;
