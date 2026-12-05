/**
 * Pages and the one way to change them: commit().
 *
 * Inside one transaction, commit() reads the latest page, builds the next version
 * from it, checks the whole page against the schema, and saves it with a revision.
 * Building from the latest page (not a copy the browser sent) is what lets two
 * devices, or a slow assistant reply, save without overwriting each other.
 */
import {
  applyOps as applyOpsToDoc,
  validatePageDoc,
  type AppliedOp,
  type CommitResponse,
  type Op,
  type PageDTO,
  type PageDoc,
  type RevisionSource,
} from '@site-studio/shared';
import { transaction, type Db } from '../db/connection';
import { describeChanges, diffDocs, isEmptyDiff, summarizeChanges } from '../lib/diff';
import { notFound } from '../lib/errors';
import type { Models } from '../models';
import { toRevisionDTO, type NewRevision } from '../models/revision.model';

export interface CommitInput {
  source: RevisionSource;
  /** Builds the next page from the latest saved one. May throw ValidationError. */
  build: (current: PageDoc) => { doc: PageDoc; ops?: AppliedOp[] };
  /** Defaults to a summary of what changed. */
  summary?: string;
  revertsRevisionId?: number;
}

interface Deps {
  db: Db;
  models: Pick<Models, 'pages' | 'revisions'>;
}

export function createPageService({ db, models }: Deps) {
  const { pages, revisions } = models;

  function get(pageId: string): PageDTO {
    const page = pages.findById(pageId);
    if (!page) throw notFound('Page');
    return page;
  }

  function createIfMissing(id: string, name: string, doc: PageDoc): void {
    if (pages.findById(id)) return;
    const page: PageDTO = { id, name, version: 1, doc: validatePageDoc(doc), updatedAt: new Date().toISOString() };
    transaction(db, () => {
      pages.insert(page);
      revisions.insert({
        pageId: id,
        version: 1,
        source: 'seed',
        summary: 'Starting page',
        doc: page.doc,
        ops: [],
        changes: [],
        revertsRevisionId: null,
        createdAt: page.updatedAt,
      });
    });
  }

  function commit(pageId: string, input: CommitInput): CommitResponse {
    return transaction(db, () => {
      const current = get(pageId);
      const built = input.build(current.doc);
      const doc = validatePageDoc(built.doc);
      if (isEmptyDiff(diffDocs(current.doc, doc))) return { page: current, revision: null };

      const changes = describeChanges(current.doc, doc);
      const page: PageDTO = { ...current, version: current.version + 1, doc, updatedAt: new Date().toISOString() };
      const revision: NewRevision = {
        pageId,
        version: page.version,
        source: input.source,
        summary: input.summary ?? summarizeChanges(changes),
        doc,
        ops: built.ops ?? [],
        changes,
        revertsRevisionId: input.revertsRevisionId ?? null,
        createdAt: page.updatedAt,
      };
      const id = revisions.insert(revision);
      pages.update(page);

      // A brand-new revision can't have been undone yet.
      return { page, revision: toRevisionDTO({ ...revision, id }, null) };
    });
  }

  /** Manual edits and assistant turns: a batch of ops applied to the latest page. */
  function applyOps(pageId: string, ops: Op[], source: 'manual' | 'assistant' = 'manual'): CommitResponse {
    return commit(pageId, { source, build: (current) => applyOpsToDoc(current, ops) });
  }

  return { get, createIfMissing, commit, applyOps };
}

export type PageService = ReturnType<typeof createPageService>;
