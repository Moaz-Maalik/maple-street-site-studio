/**
 * History: listing changes, undoing one change, and restoring an old version.
 * Undo and restore never delete anything; each is saved as a new revision.
 */
import type { CommitResponse, PageDoc, RevisionDTO } from '@site-studio/shared';
import { revertChange } from '../lib/revert';
import { conflict, notFound } from '../lib/errors';
import type { Models } from '../models';
import type { Revision } from '../models/revision.model';
import type { PageService } from './page.service';

export const REVISIONS_PAGE_SIZE = 50;

interface Deps {
  models: Pick<Models, 'revisions'>;
  pageService: PageService;
}

export function createRevisionService({ models, pageService }: Deps) {
  const { revisions } = models;

  function get(pageId: string, revisionId: number): RevisionDTO {
    return toDTO(find(pageId, revisionId));
  }

  /** Newest first, one page of results at a time. */
  function list(pageId: string, { before, limit = REVISIONS_PAGE_SIZE }: { before?: number; limit?: number } = {}): RevisionDTO[] {
    pageService.get(pageId); // 404 for an unknown page, rather than an empty list
    return revisions.list(pageId, { before, limit }).map(toDTO);
  }

  /** Reverses just this one change, keeping later edits elsewhere on the page. */
  function undo(pageId: string, revisionId: number): CommitResponse {
    const target = find(pageId, revisionId);
    if (target.version === 1) throw conflict('That is the starting page; there is nothing to undo.');
    const before = docAt(pageId, target.version - 1);
    const after = docAt(pageId, target.version);

    return pageService.commit(pageId, {
      source: 'undo',
      summary: target.source === 'undo' ? target.summary.replace(/^Undid/, 'Redid') : `Undid: ${target.summary}`,
      revertsRevisionId: target.id,
      build: (current) => {
        const result = revertChange(current, before, after);
        if (!result.ok) throw conflict(result.reason);
        return { doc: result.doc };
      },
    });
  }

  /** Puts the whole page back the way it was at a revision. */
  function restore(pageId: string, revisionId: number): CommitResponse {
    const target = find(pageId, revisionId);
    const doc = docAt(pageId, target.version);
    return pageService.commit(pageId, {
      source: 'restore',
      summary: `Restored the page to version ${target.version}`,
      build: () => ({ doc }),
    });
  }

  function find(pageId: string, revisionId: number): Revision {
    const revision = revisions.findById(pageId, revisionId);
    if (!revision) throw notFound('Change');
    return revision;
  }

  function docAt(pageId: string, version: number): PageDoc {
    const doc = revisions.findDoc(pageId, version);
    if (!doc) throw notFound(`Version ${version}`);
    return doc;
  }

  /** The undo currently in effect for a revision. An undo that was itself undone doesn't count. */
  function activeUndoOf(revisionId: number, depth = 0): number | null {
    if (depth > 50) return null;
    const undoId = revisions.findLatestUndoOf(revisionId);
    if (undoId === null) return null;
    return activeUndoOf(undoId, depth + 1) === null ? undoId : null;
  }

  function toDTO(revision: Revision): RevisionDTO {
    return {
      id: revision.id,
      version: revision.version,
      source: revision.source,
      summary: revision.summary,
      createdAt: revision.createdAt,
      changes: revision.changes,
      revertsRevisionId: revision.revertsRevisionId,
      revertedByRevisionId: activeUndoOf(revision.id),
    };
  }

  return { get, list, undo, restore };
}

export type RevisionService = ReturnType<typeof createRevisionService>;
