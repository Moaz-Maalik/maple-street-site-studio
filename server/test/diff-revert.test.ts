import { describe, expect, it } from 'vitest';
import { applyOp, applyOps, samplePage } from '@site-studio/shared';
import { describeChanges, diffDocs, summarizeChanges } from '../src/history/diff';
import { revertChange } from '../src/history/revert';

describe('diffDocs', () => {
  it('reports a single move as one moved section, not every shifted one', () => {
    const before = samplePage();
    const { doc: after } = applyOp(before, { op: 'move_section', sectionId: 'contact', toIndex: 0 });
    expect(diffDocs(before, after)).toEqual({ added: [], removed: [], updated: [], moved: ['contact'] });
  });

  it('reports added, removed and updated', () => {
    const before = samplePage();
    const { doc: after } = applyOps(before, [
      { op: 'remove_section', sectionId: 'photos' },
      { op: 'add_section', sectionType: 'banner', sectionId: 'promo' },
      { op: 'update_section', sectionId: 'about', props: { heading: 'Our story' } },
    ]);
    expect(diffDocs(before, after)).toEqual({
      added: ['promo'],
      removed: ['photos'],
      updated: ['about'],
      moved: [],
    });
  });
});

describe('describeChanges', () => {
  it('describes an hours change field by field', () => {
    const before = samplePage();
    const { doc: after } = applyOp(before, {
      op: 'update_section',
      sectionId: 'hours',
      props: { days: { monday: { closed: true } } },
    });
    const [item] = describeChanges(before, after);
    expect(item).toMatchObject({
      kind: 'updated',
      title: 'Opening hours',
      details: [{ label: 'Monday › Closed', before: 'No', after: 'Yes' }],
    });
    expect(summarizeChanges(describeChanges(before, after))).toBe('Edited Opening hours');
  });

  it('describes menu list edits by item name', () => {
    const before = samplePage();
    const menu = before.sections.find((s) => s.id === 'menu')!;
    if (menu.type !== 'menu') throw new Error('type');
    const items = [...menu.props.items.slice(1), { name: 'Pumpkin pie', description: '', price: '$30' }];
    const { doc: after } = applyOp(before, { op: 'update_section', sectionId: 'menu', props: { items } });
    const [item] = describeChanges(before, after);
    expect(item!.details[0]).toEqual({
      label: 'Items',
      after: 'Added Pumpkin pie · Removed Country sourdough',
    });
  });
});

describe('revertChange (selective undo)', () => {
  it('undoes one change while keeping later edits to other sections', () => {
    const v1 = samplePage();
    const { doc: v2 } = applyOp(v1, {
      op: 'update_section',
      sectionId: 'hours',
      props: { days: { monday: { closed: true } } },
    });
    const { doc: v3 } = applyOp(v2, {
      op: 'update_section',
      sectionId: 'about',
      props: { heading: 'Our story' },
    });
    const result = revertChange(v3, v1, v2);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doc.sections.find((s) => s.id === 'hours')).toEqual(v1.sections.find((s) => s.id === 'hours'));
    expect(result.doc.sections.find((s) => s.id === 'about')?.props).toMatchObject({ heading: 'Our story' });
  });

  it('refuses when the same section was edited again later', () => {
    const v1 = samplePage();
    const { doc: v2 } = applyOp(v1, { op: 'update_section', sectionId: 'about', props: { heading: 'A' } });
    const { doc: v3 } = applyOp(v2, { op: 'update_section', sectionId: 'about', props: { heading: 'B' } });
    const result = revertChange(v3, v1, v2);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.conflictIds).toEqual(['about']);
    expect(result.reason).toMatch(/Go back to this version/);
  });

  it('re-inserts a removed section at its old position', () => {
    const v1 = samplePage();
    const { doc: v2 } = applyOp(v1, { op: 'remove_section', sectionId: 'menu' });
    const result = revertChange(v2, v1, v2);
    expect(result.ok && result.doc.sections.map((s) => s.id)).toEqual(v1.sections.map((s) => s.id));
  });

  it('removes an added section and moves a moved one back', () => {
    const v1 = samplePage();
    const { doc: v2 } = applyOps(v1, [
      { op: 'add_section', sectionType: 'banner', sectionId: 'promo', index: 0 },
      { op: 'move_section', sectionId: 'contact', toIndex: 1 },
    ]);
    const result = revertChange(v2, v1, v2);
    expect(result.ok && result.doc).toEqual(v1);
  });

  it('undo of an undo is a redo', () => {
    const v1 = samplePage();
    const { doc: v2 } = applyOp(v1, { op: 'remove_section', sectionId: 'photos' });
    const undo = revertChange(v2, v1, v2);
    if (!undo.ok) throw new Error('undo failed');
    const redo = revertChange(undo.doc, v2, undo.doc);
    expect(redo.ok && redo.doc).toEqual(v2);
  });
});
