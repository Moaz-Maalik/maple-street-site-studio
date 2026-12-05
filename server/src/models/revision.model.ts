import type { AppliedOp, ChangeItem, PageDoc, RevisionSource } from '@site-studio/shared';
import type { Db } from '../db/connection';

interface RevisionRow {
  id: number;
  page_id: string;
  version: number;
  source: RevisionSource;
  summary: string;
  changes: string;
  reverts_revision_id: number | null;
  created_at: string;
}

/** A saved change. The full page snapshot (`doc`) is loaded separately, only when needed. */
export interface Revision {
  id: number;
  pageId: string;
  version: number;
  source: RevisionSource;
  summary: string;
  changes: ChangeItem[];
  revertsRevisionId: number | null;
  createdAt: string;
}

export interface NewRevision extends Omit<Revision, 'id'> {
  doc: PageDoc;
  ops: AppliedOp[];
}

/** Everything except the large `doc` and `ops` columns. */
const SUMMARY_COLUMNS = 'id, page_id, version, source, summary, changes, reverts_revision_id, created_at';

export function createRevisionModel(db: Db) {
  return {
    findById(pageId: string, id: number): Revision | undefined {
      const row = db
        .prepare(`SELECT ${SUMMARY_COLUMNS} FROM revisions WHERE page_id = ? AND id = ?`)
        .get(pageId, id) as RevisionRow | undefined;
      return row && toRevision(row);
    },

    /** Newest first. Pass the oldest version you already have as `before` to get the next page. */
    list(pageId: string, { before, limit }: { before?: number; limit: number }): Revision[] {
      const rows = db
        .prepare(
          `SELECT ${SUMMARY_COLUMNS} FROM revisions WHERE page_id = ? AND version < ? ORDER BY version DESC LIMIT ?`,
        )
        .all(pageId, before ?? Number.MAX_SAFE_INTEGER, limit) as unknown as RevisionRow[];
      return rows.map(toRevision);
    },

    /** The whole page as it was at `version`. */
    findDoc(pageId: string, version: number): PageDoc | undefined {
      const row = db
        .prepare('SELECT doc FROM revisions WHERE page_id = ? AND version = ?')
        .get(pageId, version) as { doc: string } | undefined;
      return row && JSON.parse(row.doc);
    },

    /** Id of the most recent revision that undid `revisionId`, if any. */
    findLatestUndoOf(revisionId: number): number | null {
      const row = db
        .prepare('SELECT id FROM revisions WHERE reverts_revision_id = ? ORDER BY id DESC LIMIT 1')
        .get(revisionId) as { id: number } | undefined;
      return row?.id ?? null;
    },

    insert(revision: NewRevision): number {
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO revisions (page_id, version, source, summary, doc, ops, changes, reverts_revision_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          revision.pageId,
          revision.version,
          revision.source,
          revision.summary,
          JSON.stringify(revision.doc),
          JSON.stringify(revision.ops),
          JSON.stringify(revision.changes),
          revision.revertsRevisionId,
          revision.createdAt,
        );
      return Number(lastInsertRowid);
    },
  };
}

export type RevisionModel = ReturnType<typeof createRevisionModel>;

function toRevision(row: RevisionRow): Revision {
  return {
    id: row.id,
    pageId: row.page_id,
    version: row.version,
    source: row.source,
    summary: row.summary,
    changes: JSON.parse(row.changes),
    revertsRevisionId: row.reverts_revision_id,
    createdAt: row.created_at,
  };
}
