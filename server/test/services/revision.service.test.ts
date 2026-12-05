import { describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID as PAGE, type Op, type Paginated, type RevisionDTO } from '@site-studio/shared';
import { HttpError } from '../../src/lib/errors';
import { setup } from '../helpers';

const editHeading = (heading: string): Op[] => [{ op: 'update_section', sectionId: 'about', props: { heading } }];

describe('revisionService', () => {
  it('lists history newest first, a page at a time, with the stored description', () => {
    const { pageService, revisionService } = setup();
    for (let i = 1; i <= 4; i++) pageService.applyOps(PAGE, editHeading(`Heading ${i}`));
    const versions = (page: Paginated<RevisionDTO>) => [page.items.map((r) => r.version), page.nextBefore];

    const first = revisionService.list(PAGE, { limit: 2 });
    expect(versions(first)).toEqual([[5, 4], 4]);
    expect(first.items[0]!.changes).toMatchObject([{ details: [{ label: 'Heading', before: 'Heading 3', after: 'Heading 4' }] }]);
    expect(versions(revisionService.list(PAGE, { before: 4, limit: 2 }))).toEqual([[3, 2], 2]);
    expect(versions(revisionService.list(PAGE, { before: 2, limit: 2 }))).toEqual([[1], null]);
    // Exactly a full page left: no "load more" that would come back empty.
    expect(versions(revisionService.list(PAGE, { before: 3, limit: 2 }))).toEqual([[2, 1], null]);
  });

  it('undo, redo and the revertedBy marker', () => {
    const { pageService, revisionService } = setup();
    const { revision } = pageService.applyOps(PAGE, editHeading('Our story'));
    const undo = revisionService.undo(PAGE, revision!.id);
    expect(undo.revision).toMatchObject({ source: 'undo', summary: 'Undid: Edited Text: Our story', revertsRevisionId: revision!.id });
    expect(revisionService.get(PAGE, revision!.id).revertedByRevisionId).toBe(undo.revision!.id);

    const redo = revisionService.undo(PAGE, undo.revision!.id);
    expect(redo.revision!.summary).toBe('Redid: Edited Text: Our story');
    expect(pageService.get(PAGE).doc.sections.find((s) => s.id === 'about')!.props).toMatchObject({ heading: 'Our story' });
    // The undo was itself undone, so the original change is back in effect.
    expect(revisionService.get(PAGE, revision!.id).revertedByRevisionId).toBeNull();
  });

  it('refuses an undo that would lose later work, with a 409', () => {
    const { pageService, revisionService } = setup();
    const first = pageService.applyOps(PAGE, editHeading('A'));
    pageService.applyOps(PAGE, editHeading('B'));
    let error: unknown;
    try {
      revisionService.undo(PAGE, first.revision!.id);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(409);
  });

  it('restore brings back an old version as a new revision', () => {
    const { pageService, revisionService } = setup();
    pageService.applyOps(PAGE, editHeading('A'));
    pageService.applyOps(PAGE, [{ op: 'remove_section', sectionId: 'photos' }]);
    const seed = revisionService.list(PAGE).items.at(-1)!;
    const { page, revision } = revisionService.restore(PAGE, seed.id);
    expect(page.version).toBe(4);
    expect(revision!.source).toBe('restore');
    expect(page.doc.sections.map((s) => s.id)).toContain('photos');
  });

  it('marks what is undone correctly through undo, redo and undo again', () => {
    const { pageService, revisionService } = setup();
    const heading = (sectionId: string, text: string): Op[] => [{ op: 'update_section', sectionId, props: { heading: text } }];
    const a = pageService.applyOps(PAGE, heading('about', 'A')).revision!;
    const b = pageService.applyOps(PAGE, heading('menu', 'B')).revision!;
    const c = pageService.applyOps(PAGE, heading('contact', 'C')).revision!;

    const undoA = revisionService.undo(PAGE, a.id).revision!; // A undone
    const undoB = revisionService.undo(PAGE, b.id).revision!;
    const redoB = revisionService.undo(PAGE, undoB.id).revision!; // B back in effect
    const undoC = revisionService.undo(PAGE, c.id).revision!;
    const redoC = revisionService.undo(PAGE, undoC.id).revision!;
    const undoRedoC = revisionService.undo(PAGE, redoC.id).revision!; // C undone again

    const marker = (id: number) => revisionService.getMany(PAGE, [id]).get(id)!.revertedByRevisionId;
    expect(marker(a.id)).toBe(undoA.id);
    expect(marker(b.id)).toBeNull();
    expect(marker(undoB.id)).toBe(redoB.id);
    expect(marker(c.id)).toBe(undoC.id);
    expect(marker(undoC.id)).toBeNull();
    expect(marker(redoC.id)).toBe(undoRedoC.id);
    // The batched list agrees with the one-by-one lookups.
    for (const revision of revisionService.list(PAGE).items) expect(revision.revertedByRevisionId).toBe(marker(revision.id));
  });
});
