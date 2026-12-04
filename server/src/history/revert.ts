/**
 * Selective undo: reverse ONE past change (before → after) on top of the
 * current page, touching only the sections that change touched. Later edits
 * to other sections survive. If a section the change touched has been edited
 * since, we refuse rather than silently throw that later work away.
 */
import {
  ValidationError,
  clamp,
  deepEqual,
  sectionTitle,
  validatePageDoc,
  type PageDoc,
  type Section,
} from '@site-studio/shared';
import { diffDocs } from './diff';

export type RevertResult =
  | { ok: true; doc: PageDoc }
  | { ok: false; reason: string; conflictIds: string[] };

export function revertChange(current: PageDoc, before: PageDoc, after: PageDoc): RevertResult {
  const diff = diffDocs(before, after);
  const find = (doc: PageDoc, id: string) => doc.sections.find((s) => s.id === id);
  const conflicts: Section[] = [];

  // 1. Detect conflicts: sections this change produced must still look the way it left them.
  for (const id of [...diff.updated, ...diff.added]) {
    const now = find(current, id);
    const then = find(after, id)!;
    if (now && !deepEqual(now.props, then.props)) conflicts.push(now);
    if (!now && diff.updated.includes(id)) conflicts.push(then); // deleted since
  }
  if (conflicts.length) {
    const names = conflicts.map((s) => `"${sectionTitle(s)}"`).join(', ');
    return {
      ok: false,
      conflictIds: conflicts.map((s) => s.id),
      reason: `${names} ${conflicts.length === 1 ? 'was' : 'were'} changed again after this, so undoing it now would lose that later work. Use “Go back to this version” in History instead.`,
    };
  }

  let sections = [...current.sections];

  // 2. Drop sections this change added.
  sections = sections.filter((s) => !diff.added.includes(s.id));

  // 3. Put back the props of sections it edited.
  sections = sections.map((s) => (diff.updated.includes(s.id) ? find(before, s.id)! : s));

  // 4. Re-insert sections it removed, near their old position.
  const beforeIndex = (id: string) => before.sections.findIndex((s) => s.id === id);
  for (const id of [...diff.removed].sort((a, b) => beforeIndex(a) - beforeIndex(b))) {
    if (sections.some((s) => s.id === id)) continue;
    sections.splice(clamp(beforeIndex(id), 0, sections.length), 0, find(before, id)!);
  }

  // 5. Move back sections it moved.
  for (const id of diff.moved) {
    const from = sections.findIndex((s) => s.id === id);
    if (from === -1) continue;
    const [section] = sections.splice(from, 1);
    sections.splice(clamp(beforeIndex(id), 0, sections.length), 0, section!);
  }

  try {
    return { ok: true, doc: validatePageDoc({ ...current, sections }) };
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return {
      ok: false,
      conflictIds: [],
      reason: `Undoing this would break a page rule (${error.message}). Use “Go back to this version” in History instead.`,
    };
  }
}
