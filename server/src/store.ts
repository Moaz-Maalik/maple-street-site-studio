/**
 * Persistence: pages, their full revision history, chat and unsupported requests.
 *
 * Every write goes through commit(): inside one transaction it reads the latest
 * page, builds the next document from it, re-validates the whole page, and
 * records a revision. Building from the *latest* page (rather than trusting a
 * client copy) is what lets two devices, or a slow assistant turn, interleave
 * without clobbering each other: ops are re-applied, not snapshots overwritten.
 */
import {
  validatePageDoc,
  type AppliedOp,
  type ChangeItem,
  type ChatMessageDTO,
  type PageDTO,
  type PageDoc,
  type RevisionDTO,
  type RevisionSource,
} from '@site-studio/shared';
import { transaction, type Db } from './db';
import { describeChanges, diffDocs, isEmptyDiff, summarizeChanges } from './history/diff';
import { revertChange } from './history/revert';
import { conflict, notFound } from './errors';

interface PageRow {
  id: string;
  name: string;
  version: number;
  doc: string;
  updated_at: string;
}

interface RevisionRow {
  id: number;
  page_id: string;
  version: number;
  source: RevisionSource;
  summary: string;
  doc: string;
  ops: string;
  changes: string;
  reverts_revision_id: number | null;
  created_at: string;
}

interface MessageRow {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  revision_id: number | null;
  created_at: string;
}

export interface CommitInput {
  source: RevisionSource;
  /**
   * Build the next document from the latest stored one, returning the ops
   * actually applied (if the change is op-based). May throw ValidationError.
   */
  build: (current: PageDoc) => { doc: PageDoc; ops?: AppliedOp[] };
  summary?: string;
  revertsRevisionId?: number;
}

export interface CommitResult {
  page: PageDTO;
  revision: RevisionDTO | null;
}

const now = () => new Date().toISOString();

export const REVISIONS_PAGE_SIZE = 50;

export class PageStore {
  constructor(private readonly db: Db) {}

  // ---------------------------------------------------------------- pages

  ensurePage(id: string, name: string, doc: PageDoc): void {
    if (this.findPageRow(id)) return;
    const valid = validatePageDoc(doc);
    transaction(this.db, () => {
      const at = now();
      this.db
        .prepare('INSERT INTO pages (id, name, version, doc, updated_at) VALUES (?, ?, 1, ?, ?)')
        .run(id, name, JSON.stringify(valid), at);
      this.db
        .prepare(
          `INSERT INTO revisions (page_id, version, source, summary, doc, ops, changes, created_at)
           VALUES (?, 1, 'seed', 'Starting page', ?, '[]', '[]', ?)`,
        )
        .run(id, JSON.stringify(valid), at);
    });
  }

  getPage(id: string): PageDTO {
    const row = this.findPageRow(id);
    if (!row) throw notFound('Page');
    return toPageDTO(row);
  }

  private findPageRow(id: string): PageRow | undefined {
    return this.db.prepare('SELECT * FROM pages WHERE id = ?').get(id) as PageRow | undefined;
  }

  // -------------------------------------------------------------- changes

  commit(pageId: string, input: CommitInput): CommitResult {
    return transaction(this.db, () => {
      const page = this.getPage(pageId);
      const built = input.build(page.doc);
      const next = validatePageDoc(built.doc);
      const changes = describeChanges(page.doc, next);
      if (isEmptyDiff(diffDocs(page.doc, next))) return { page, revision: null };

      const version = page.version + 1;
      const at = now();
      const summary = input.summary ?? summarizeChanges(changes);
      const json = JSON.stringify(next);
      const { lastInsertRowid } = this.db
        .prepare(
          `INSERT INTO revisions (page_id, version, source, summary, doc, ops, changes, reverts_revision_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          pageId,
          version,
          input.source,
          summary,
          json,
          JSON.stringify(built.ops ?? []),
          JSON.stringify(changes),
          input.revertsRevisionId ?? null,
          at,
        );
      this.db
        .prepare('UPDATE pages SET version = ?, doc = ?, updated_at = ? WHERE id = ?')
        .run(version, json, at, pageId);

      return {
        page: { ...page, version, doc: next, updatedAt: at },
        revision: this.getRevision(pageId, Number(lastInsertRowid)),
      };
    });
  }

  /** Selective undo of one revision (see shared/src/revert.ts). */
  undo(pageId: string, revisionId: number): CommitResult {
    const target = this.findRevisionRow(pageId, revisionId);
    if (target.version === 1) throw conflict('That is the starting page; there is nothing to undo.');
    const before = this.docAtVersion(pageId, target.version - 1);
    const after = JSON.parse(target.doc) as PageDoc;
    const summary =
      target.source === 'undo' ? target.summary.replace(/^Undid/, 'Redid') : `Undid: ${target.summary}`;

    return this.commit(pageId, {
      source: 'undo',
      summary,
      revertsRevisionId: target.id,
      build: (current) => {
        const result = revertChange(current, before, after);
        if (!result.ok) throw conflict(result.reason);
        return { doc: result.doc };
      },
    });
  }

  /** Put the whole page back the way it was at a revision. Recorded as a new revision. */
  restore(pageId: string, revisionId: number): CommitResult {
    const target = this.findRevisionRow(pageId, revisionId);
    const doc = JSON.parse(target.doc) as PageDoc;
    return this.commit(pageId, {
      source: 'restore',
      summary: `Restored the page to version ${target.version}`,
      build: () => ({ doc }),
    });
  }

  // ------------------------------------------------------------ revisions

  getRevision(pageId: string, revisionId: number): RevisionDTO {
    return this.toRevisionDTO(this.findRevisionRow(pageId, revisionId));
  }

  /** Newest first, one page of results at a time. Pass the last version you got as `before` for the next page. */
  listRevisions(pageId: string, { before, limit = REVISIONS_PAGE_SIZE }: { before?: number; limit?: number } = {}): RevisionDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM revisions WHERE page_id = ? AND version < ? ORDER BY version DESC LIMIT ?')
      .all(pageId, before ?? Number.MAX_SAFE_INTEGER, limit) as unknown as RevisionRow[];
    return rows.map((row) => this.toRevisionDTO(row));
  }

  private findRevisionRow(pageId: string, revisionId: number): RevisionRow {
    const row = this.db
      .prepare('SELECT * FROM revisions WHERE page_id = ? AND id = ?')
      .get(pageId, revisionId) as RevisionRow | undefined;
    if (!row) throw notFound('Change');
    return row;
  }

  private docAtVersion(pageId: string, version: number): PageDoc {
    const row = this.db
      .prepare('SELECT doc FROM revisions WHERE page_id = ? AND version = ?')
      .get(pageId, version) as { doc: string } | undefined;
    if (!row) throw notFound(`Version ${version}`);
    return JSON.parse(row.doc) as PageDoc;
  }

  /** The undo currently in effect for a revision, if any (an undone undo doesn't count). */
  private activeUndoOf(revisionId: number, depth = 0): number | null {
    if (depth > 50) return null;
    const undo = this.db
      .prepare('SELECT id FROM revisions WHERE reverts_revision_id = ? ORDER BY id DESC LIMIT 1')
      .get(revisionId) as { id: number } | undefined;
    if (!undo) return null;
    return this.activeUndoOf(undo.id, depth + 1) === null ? undo.id : null;
  }

  private toRevisionDTO(row: RevisionRow): RevisionDTO {
    return {
      id: row.id,
      version: row.version,
      source: row.source,
      summary: row.summary,
      createdAt: row.created_at,
      changes: JSON.parse(row.changes) as ChangeItem[],
      revertsRevisionId: row.reverts_revision_id,
      revertedByRevisionId: this.activeUndoOf(row.id),
    };
  }

  // ----------------------------------------------------------------- chat

  addMessage(pageId: string, role: 'user' | 'assistant', text: string, revisionId: number | null = null): number {
    const { lastInsertRowid } = this.db
      .prepare('INSERT INTO chat_messages (page_id, role, text, revision_id, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(pageId, role, text, revisionId, now());
    return Number(lastInsertRowid);
  }

  listMessages(pageId: string, limit = 200): ChatMessageDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM (SELECT * FROM chat_messages WHERE page_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC')
      .all(pageId, limit) as unknown as MessageRow[];
    return rows.map((r) => ({
      id: r.id,
      role: r.role,
      text: r.text,
      createdAt: r.created_at,
      change: r.revision_id ? this.getRevision(pageId, r.revision_id) : null,
    }));
  }

  // ------------------------------------------------- unsupported requests

  addUnsupportedRequest(pageId: string, request: string): void {
    this.db
      .prepare('INSERT INTO unsupported_requests (page_id, request, created_at) VALUES (?, ?, ?)')
      .run(pageId, request, now());
  }

  listUnsupportedRequests(pageId: string): { id: number; request: string; createdAt: string }[] {
    return (
      this.db
        .prepare('SELECT id, request, created_at FROM unsupported_requests WHERE page_id = ? ORDER BY id DESC')
        .all(pageId) as unknown as { id: number; request: string; created_at: string }[]
    ).map((r) => ({ id: r.id, request: r.request, createdAt: r.created_at }));
  }
}

function toPageDTO(row: PageRow): PageDTO {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    doc: JSON.parse(row.doc) as PageDoc,
    updatedAt: row.updated_at,
  };
}
