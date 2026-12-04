import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  applyOp,
  applyOps,
  samplePage,
  validatePageDoc,
  type PageDoc,
} from '../src';

const page = (): PageDoc => samplePage();
const hours = (doc: PageDoc) => doc.sections.find((s) => s.type === 'hours')!;

describe('sample page', () => {
  it('is valid against the schema', () => {
    expect(() => validatePageDoc(samplePage())).not.toThrow();
  });
});

describe('update_section', () => {
  it('deep-merges nested objects so one day can change on its own', () => {
    const { doc } = applyOp(page(), {
      op: 'update_section',
      sectionId: 'hours',
      props: { days: { monday: { closed: true } } },
    });
    const h = hours(doc);
    if (h.type !== 'hours') throw new Error('type');
    expect(h.props.days.monday).toEqual({ closed: true, open: '07:00', close: '18:00' });
    expect(h.props.days.tuesday.closed).toBe(false);
  });

  it('replaces lists wholesale', () => {
    const { doc } = applyOp(page(), {
      op: 'update_section',
      sectionId: 'menu',
      props: { items: [{ name: 'Pumpkin pie', description: '', price: '$30' }] },
    });
    const menu = doc.sections.find((s) => s.id === 'menu')!;
    expect(menu.props).toMatchObject({ items: [{ name: 'Pumpkin pie' }] });
  });

  it('rejects fields that are not in the schema', () => {
    expect(() =>
      applyOp(page(), { op: 'update_section', sectionId: 'about', props: { fontColor: 'purple' } }),
    ).toThrow(/fontColor|Unrecognized/i);
  });

  it('rejects invalid values with a readable message', () => {
    expect(() =>
      applyOp(page(), {
        op: 'update_section',
        sectionId: 'hours',
        props: { days: { monday: { open: '7am' } } },
      }),
    ).toThrow(/props\.days\.monday\.open: Use a 24-hour time/);
  });

  it('rejects closing before opening', () => {
    expect(() =>
      applyOp(page(), {
        op: 'update_section',
        sectionId: 'hours',
        props: { days: { monday: { open: '18:00', close: '07:00' } } },
      }),
    ).toThrow(/Closing time must be after opening time/);
  });

  it('errors on an unknown section id', () => {
    expect(() => applyOp(page(), { op: 'update_section', sectionId: 'nope', props: {} })).toThrow(
      ValidationError,
    );
  });

  it('does not mutate the input document', () => {
    const before = page();
    const snapshot = structuredClone(before);
    applyOp(before, { op: 'update_section', sectionId: 'about', props: { heading: 'Hi' } });
    expect(before).toEqual(snapshot);
  });
});

describe('add_section', () => {
  it('fills defaults, assigns an id and inserts at the index', () => {
    const { doc, op } = applyOp(page(), {
      op: 'add_section',
      sectionType: 'text',
      props: { heading: 'Holiday pie pre-orders', body: 'Order by [date].' },
      index: 2,
    });
    expect(op.op === 'add_section' && op.sectionId).toMatch(/^text-/);
    expect(doc.sections[2]).toMatchObject({
      type: 'text',
      props: { heading: 'Holiday pie pre-orders', body: 'Order by [date].' },
    });
  });

  it('clamps the index to the end of the page', () => {
    const { doc } = applyOp(page(), { op: 'add_section', sectionType: 'banner', index: 99 });
    expect(doc.sections.at(-1)?.type).toBe('banner');
  });

  it('enforces max-per-page rules', () => {
    expect(() => applyOp(page(), { op: 'add_section', sectionType: 'hours' })).toThrow(/limit/);
    expect(() => applyOp(page(), { op: 'add_section', sectionType: 'hero' })).toThrow(/limit/);
  });

  it('rejects section types that do not exist', () => {
    expect(() =>
      // @ts-expect-error -- deliberately invalid input, as the model might send
      applyOp(page(), { op: 'add_section', sectionType: 'booking_form' }),
    ).toThrow(ValidationError);
  });

  it('keeps a supplied id so replays are deterministic', () => {
    const { op } = applyOp(page(), { op: 'add_section', sectionType: 'banner', sectionId: 'promo' });
    const replay = applyOps(page(), [op]);
    expect(replay.doc.sections.some((s) => s.id === 'promo')).toBe(true);
  });
});

describe('remove_section and move_section', () => {
  it('removes a section', () => {
    const { doc } = applyOp(page(), { op: 'remove_section', sectionId: 'photos' });
    expect(doc.sections.map((s) => s.id)).not.toContain('photos');
  });

  it('moves a section', () => {
    const { doc } = applyOp(page(), { op: 'move_section', sectionId: 'hours', toIndex: 1 });
    expect(doc.sections.map((s) => s.id).slice(0, 3)).toEqual(['hero', 'hours', 'about']);
  });

  it('rejects an out-of-range move', () => {
    expect(() => applyOp(page(), { op: 'move_section', sectionId: 'hours', toIndex: 6 })).toThrow(
      /out of range/,
    );
  });
});

describe('applyOps', () => {
  it('is all-or-nothing', () => {
    const original = page();
    expect(() =>
      applyOps(original, [
        { op: 'remove_section', sectionId: 'photos' },
        { op: 'remove_section', sectionId: 'photos' },
      ]),
    ).toThrow();
    expect(original.sections.map((s) => s.id)).toContain('photos');
  });
});
