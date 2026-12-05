import { describe, expect, it } from 'vitest';
import { SAMPLE_PAGE_ID as PAGE, type Op } from '@site-studio/shared';
import { HttpError } from '../../src/lib/errors';
import { setup } from '../helpers';

const editHeading = (heading: string): Op[] => [{ op: 'update_section', sectionId: 'about', props: { heading } }];

describe('revisionService', () => {
  it('lists history newest first, a page at a time, with the stored description', () => {
    const { pageService, revisionService } = setup();
    for (let i = 1; i <= 4; i++) pageService.applyOps(PAGE, editHeading(`Heading ${i}`));
    const first = revisionService.list(PAGE, { limit: 2 });
    expect(first.map((r) => r.version)).toEqual([5, 4]);
    expect(first[0]!.changes).toMatchObject([{ details: [{ label: 'Heading', before: 'Heading 3', after: 'Heading 4' }] }]);
    expect(revisionService.list(PAGE, { before: 4, limit: 2 }).map((r) => r.version)).toEqual([3, 2]);
    expect(revisionService.list(PAGE, { before: 2, limit: 2 }).map((r) => r.version)).toEqual([1]);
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
    const seed = revisionService.list(PAGE).at(-1)!;
    const { page, revision } = revisionService.restore(PAGE, seed.id);
    expect(page.version).toBe(4);
    expect(revision!.source).toBe('restore');
    expect(page.doc.sections.map((s) => s.id)).toContain('photos');
  });
});
