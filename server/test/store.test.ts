import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyOps, SAMPLE_PAGE_ID as PAGE, ValidationError } from '@site-studio/shared';
import { HttpError } from '../src/errors';
import { newStore } from './helpers';

const edit = (heading: string) => (doc: Parameters<typeof applyOps>[0]) =>
  applyOps(doc, [{ op: 'update_section', sectionId: 'about', props: { heading } }]);

describe('PageStore', () => {
  it('seeds the sample page as version 1', () => {
    const store = newStore();
    expect(store.getPage(PAGE).version).toBe(1);
    expect(store.listRevisions(PAGE)).toMatchObject([{ version: 1, source: 'seed' }]);
  });

  it('records each change as a revision with a description', () => {
    const store = newStore();
    const { page, revision } = store.commit(PAGE, { source: 'manual', build: edit('Our story') });
    expect(page.version).toBe(2);
    expect(revision).toMatchObject({
      source: 'manual',
      summary: 'Edited Text: Our story',
      changes: [{ sectionId: 'about', kind: 'updated', details: [{ label: 'Heading', before: 'About us', after: 'Our story' }] }],
    });
  });

  it('lists history newest first, a page at a time, with the stored description', () => {
    const store = newStore();
    for (let i = 1; i <= 4; i++) store.commit(PAGE, { source: 'manual', build: edit(`Heading ${i}`) });
    const first = store.listRevisions(PAGE, { limit: 2 });
    expect(first.map((r) => r.version)).toEqual([5, 4]);
    expect(first[0]!.changes).toMatchObject([{ details: [{ label: 'Heading', before: 'Heading 3', after: 'Heading 4' }] }]);
    const next = store.listRevisions(PAGE, { before: 4, limit: 2 });
    expect(next.map((r) => r.version)).toEqual([3, 2]);
    expect(store.listRevisions(PAGE, { before: 2, limit: 2 }).map((r) => r.version)).toEqual([1]);
  });

  it('skips no-op changes', () => {
    const store = newStore();
    const { revision } = store.commit(PAGE, { source: 'manual', build: edit('About us') });
    expect(revision).toBeNull();
    expect(store.getPage(PAGE).version).toBe(1);
  });

  it('rolls back and stores nothing when a change is invalid', () => {
    const store = newStore();
    expect(() =>
      store.commit(PAGE, {
        source: 'manual',
        build: (doc) => applyOps(doc, [{ op: 'add_section', sectionType: 'hero' }]),
      }),
    ).toThrow(ValidationError);
    expect(store.getPage(PAGE).version).toBe(1);
  });

  it('undo, redo and the revertedBy marker', () => {
    const store = newStore();
    const { revision } = store.commit(PAGE, { source: 'manual', build: edit('Our story') });
    const undo = store.undo(PAGE, revision!.id);
    expect(undo.revision).toMatchObject({ source: 'undo', summary: 'Undid: Edited Text: Our story', revertsRevisionId: revision!.id });
    expect(store.getRevision(PAGE, revision!.id).revertedByRevisionId).toBe(undo.revision!.id);

    const redo = store.undo(PAGE, undo.revision!.id);
    expect(redo.revision!.summary).toBe('Redid: Edited Text: Our story');
    expect(store.getPage(PAGE).doc.sections.find((s) => s.id === 'about')!.props).toMatchObject({ heading: 'Our story' });
    // The undo was itself undone, so the original change is back in effect.
    expect(store.getRevision(PAGE, revision!.id).revertedByRevisionId).toBeNull();
  });

  it('refuses an undo that would lose later work, with a 409', () => {
    const store = newStore();
    const first = store.commit(PAGE, { source: 'manual', build: edit('A') });
    store.commit(PAGE, { source: 'manual', build: edit('B') });
    let error: unknown;
    try {
      store.undo(PAGE, first.revision!.id);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(409);
  });

  it('restore brings back an old version as a new revision', () => {
    const store = newStore();
    store.commit(PAGE, { source: 'manual', build: edit('A') });
    store.commit(PAGE, { source: 'manual', build: (doc) => applyOps(doc, [{ op: 'remove_section', sectionId: 'photos' }]) });
    const seed = store.listRevisions(PAGE).at(-1)!;
    const { page, revision } = store.restore(PAGE, seed.id);
    expect(page.version).toBe(4);
    expect(revision!.source).toBe('restore');
    expect(page.doc.sections.map((s) => s.id)).toContain('photos');
  });

  it('keeps everything across a restart (same database file)', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'site-studio-')), 'test.db');
    const first = newStore(file);
    first.commit(PAGE, { source: 'manual', build: edit('Saved for tomorrow') });
    first.addMessage(PAGE, 'user', 'hello');
    const second = newStore(file);
    expect(second.getPage(PAGE).version).toBe(2);
    expect(second.getPage(PAGE).doc.sections.find((s) => s.id === 'about')!.props).toMatchObject({ heading: 'Saved for tomorrow' });
    expect(second.listMessages(PAGE).map((m) => m.text)).toEqual(['hello']);
  });
});
