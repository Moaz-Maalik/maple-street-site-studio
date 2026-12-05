/**
 * History: listing changes, undoing one change, and restoring an old version.
 * Undo and restore never delete anything; each is saved as a new revision.
 */
import type { CommitResponse, PageDoc, Paginated, RevisionDTO } from '@site-studio/shared';
import { revertChange } from '../lib/revert';
import { conflict, notFound } from '../lib/errors';
import type { Models } from '../models';
import { toRevisionDTO, type Revision } from '../models/revision.model';
import type { PageService } from './page.service';

export const REVISIONS_PAGE_SIZE = 50;
/** Safety limit when following undo → redo → undo … chains. */
const MAX_UNDO_CHAIN = 50;

interface Deps {
  models: Pick<Models, 'revisions'>;
  pageService: PageService;
}

export function createRevisionService({ models, pageService }: Deps) {
  const { revisions } = models;

  function get(pageId: string, revisionId: number): RevisionDTO {
    return toDTOs([find(pageId, revisionId)])[0]!;
  }

  /** Several revisions by id, in a fixed number of queries however many there are. */
  function getMany(pageId: string, revisionIds: number[]): Map<number, RevisionDTO> {
    const dtos = toDTOs(revisions.findByIds(pageId, [...new Set(revisionIds)]));
    return new Map(dtos.map((dto) => [dto.id, dto]));
  }

  /** Newest first, one page of results at a time. */
  function list(
    pageId: string,
    { before, limit = REVISIONS_PAGE_SIZE }: { before?: number; limit?: number } = {},
  ): Paginated<RevisionDTO> {
    pageService.get(pageId); // 404 for an unknown page, rather than an empty list
    // One extra row says whether there are older revisions. Newest first, so it's the last.
    const rows = revisions.list(pageId, { before, limit: limit + 1 });
    const items = toDTOs(rows.slice(0, limit));
    return { items, nextBefore: rows.length > limit ? items.at(-1)!.version : null };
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

  /**
   * For each revision, the undo currently in effect, if any. An undo that was itself
   * undone (a redo) doesn't count, so this follows chains: change ← undo ← redo ← …
   *
   * Batched to avoid one query per revision (N+1): each round looks up the latest undo
   * of every revision found so far in one query. Most chains are 1–2 long.
   */
  function activeUndos(revisionIds: number[]): Map<number, number | null> {
    const latestUndo = new Map<number, number>();
    let lookUp = revisionIds;
    for (let round = 0; lookUp.length > 0 && round < MAX_UNDO_CHAIN; round++) {
      const found = revisions.findLatestUndosOf(lookUp);
      for (const [target, undo] of found) latestUndo.set(target, undo);
      lookUp = [...found.values()];
    }

    // Walk each chain in memory: an undo is in effect unless it was undone itself.
    const activeUndoOf = (revisionId: number, depth = 0): number | null => {
      const undo = latestUndo.get(revisionId);
      if (undo === undefined || depth >= MAX_UNDO_CHAIN) return null;
      return activeUndoOf(undo, depth + 1) === null ? undo : null;
    };
    return new Map(revisionIds.map((id) => [id, activeUndoOf(id)]));
  }

  function toDTOs(list: Revision[]): RevisionDTO[] {
    const undoneBy = activeUndos(list.map((revision) => revision.id));
    return list.map((revision) => toRevisionDTO(revision, undoneBy.get(revision.id) ?? null));
  }

  return { get, getMany, list, undo, restore };
}

export type RevisionService = ReturnType<typeof createRevisionService>;
