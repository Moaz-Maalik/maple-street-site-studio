/**
 * "What changed" — computed from before/after snapshots, never from what the
 * model says it did. Used for chat change cards, history and undo.
 */
import {
  deepEqual,
  getDefinition,
  isPlainObject,
  sectionTitle,
  type ChangeDetail,
  type ChangeItem,
  type ChangeKind,
  type FieldSpec,
  type PageDoc,
  type Section,
} from '@site-studio/shared';

export interface DocDiff {
  added: string[];
  removed: string[];
  updated: string[];
  moved: string[];
}

/** Indices (into `seq`) of one longest increasing subsequence. */
function longestIncreasing(seq: number[]): Set<number> {
  const tails: number[] = [];
  const prev: number[] = new Array(seq.length).fill(-1);
  for (let i = 0; i < seq.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seq[tails[mid]!]! < seq[i]!) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1]!;
    tails[lo] = i;
  }
  const keep = new Set<number>();
  let k = tails.length ? tails[tails.length - 1]! : -1;
  while (k !== -1) {
    keep.add(k);
    k = prev[k]!;
  }
  return keep;
}

export function diffDocs(before: PageDoc, after: PageDoc): DocDiff {
  const beforeById = new Map(before.sections.map((s) => [s.id, s]));
  const afterById = new Map(after.sections.map((s) => [s.id, s]));

  const added = after.sections.filter((s) => !beforeById.has(s.id)).map((s) => s.id);
  const removed = before.sections.filter((s) => !afterById.has(s.id)).map((s) => s.id);
  const updated = after.sections
    .filter((s) => {
      const old = beforeById.get(s.id);
      return old !== undefined && !deepEqual(old.props, s.props);
    })
    .map((s) => s.id);

  // Moved = sections common to both whose relative order changed, minimised:
  // the longest run that kept its order counts as "stayed put".
  const commonBefore = before.sections.filter((s) => afterById.has(s.id)).map((s) => s.id);
  const rank = new Map(commonBefore.map((id, i) => [id, i]));
  const commonAfter = after.sections.filter((s) => beforeById.has(s.id)).map((s) => s.id);
  const stayed = longestIncreasing(commonAfter.map((id) => rank.get(id)!));
  const moved = commonAfter.filter((_, i) => !stayed.has(i));

  return { added, removed, updated, moved };
}

export function affectedSectionIds(diff: DocDiff): string[] {
  return [...new Set([...diff.added, ...diff.removed, ...diff.updated, ...diff.moved])];
}

export function isEmptyDiff(diff: DocDiff): boolean {
  return affectedSectionIds(diff).length === 0;
}

// ---------------------------------------------------------------------------
// Human-readable descriptions
// ---------------------------------------------------------------------------

const MAX_SNIPPET = 140;

function snippet(value: unknown): string {
  if (value === undefined || value === null || value === '') return '(empty)';
  const s = String(value).replace(/\s+/g, ' ').trim();
  return s.length > MAX_SNIPPET ? `${s.slice(0, MAX_SNIPPET - 1)}…` : s;
}

function fieldDetails(
  fields: FieldSpec[],
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  prefix: string,
): ChangeDetail[] {
  const details: ChangeDetail[] = [];
  for (const field of fields) {
    const b = before[field.key];
    const a = after[field.key];
    if (deepEqual(a, b)) continue;
    const label = prefix ? `${prefix} › ${field.label}` : field.label;

    switch (field.kind) {
      case 'group':
        details.push(
          ...fieldDetails(
            field.fields,
            isPlainObject(b) ? b : {},
            isPlainObject(a) ? a : {},
            label === 'Days' ? '' : label,
          ),
        );
        break;
      case 'checkbox':
        details.push({ label, before: b ? 'Yes' : 'No', after: a ? 'Yes' : 'No' });
        break;
      case 'select': {
        const name = (v: unknown) => field.options.find((o) => o.value === v)?.label ?? snippet(v);
        details.push({ label, before: name(b), after: name(a) });
        break;
      }
      case 'list':
        details.push(listDetail(field, Array.isArray(b) ? b : [], Array.isArray(a) ? a : [], label));
        break;
      default:
        details.push({ label, before: snippet(b), after: snippet(a) });
    }
  }
  return details;
}

function listDetail(
  field: Extract<FieldSpec, { kind: 'list' }>,
  before: unknown[],
  after: unknown[],
  label: string,
): ChangeDetail {
  const titleOf = (item: unknown) =>
    field.itemTitleKey && isPlainObject(item) ? String(item[field.itemTitleKey] ?? '').trim() : '';
  const beforeTitles = before.map(titleOf);
  const afterTitles = after.map(titleOf);

  if (field.itemTitleKey && beforeTitles.every(Boolean) && afterTitles.every(Boolean)) {
    const added = afterTitles.filter((t) => !beforeTitles.includes(t));
    const removed = beforeTitles.filter((t) => !afterTitles.includes(t));
    const edited = afterTitles.filter((t, i) => {
      const j = beforeTitles.indexOf(t);
      return j !== -1 && !deepEqual(before[j], after[i]);
    });
    const parts = [
      added.length ? `Added ${added.join(', ')}` : '',
      removed.length ? `Removed ${removed.join(', ')}` : '',
      edited.length ? `Edited ${edited.join(', ')}` : '',
    ].filter(Boolean);
    if (!parts.length) parts.push('Reordered');
    return { label, after: parts.join(' · ') };
  }

  const plural = (n: number) => `${n} ${field.itemLabel}${n === 1 ? '' : 's'}`;
  return before.length === after.length
    ? { label, after: `Edited ${field.itemLabel}s` }
    : { label, before: plural(before.length), after: plural(after.length) };
}

function describeTitle(section: Section): string {
  const def = getDefinition(section.type);
  const title = sectionTitle(section);
  return title === def.label ? def.label : `${def.label}: ${title}`;
}

export function describeChanges(before: PageDoc, after: PageDoc): ChangeItem[] {
  const diff = diffDocs(before, after);
  const beforeById = new Map(before.sections.map((s) => [s.id, s]));
  const items: ChangeItem[] = [];

  for (const section of after.sections) {
    const old = beforeById.get(section.id);
    if (diff.added.includes(section.id)) {
      items.push({ sectionId: section.id, kind: 'added', title: describeTitle(section), details: [] });
      continue;
    }
    if (old && diff.updated.includes(section.id)) {
      const details = fieldDetails(
        getDefinition(section.type).fields,
        old.props as Record<string, unknown>,
        section.props as Record<string, unknown>,
        '',
      );
      if (diff.moved.includes(section.id)) details.push({ label: 'Position', after: 'Moved' });
      items.push({ sectionId: section.id, kind: 'updated', title: describeTitle(section), details });
      continue;
    }
    if (diff.moved.includes(section.id)) {
      const to = after.sections.findIndex((s) => s.id === section.id);
      items.push({
        sectionId: section.id,
        kind: 'moved',
        title: describeTitle(section),
        details: [{ label: 'Position', after: `Now section ${to + 1} of ${after.sections.length}` }],
      });
    }
  }
  for (const id of diff.removed) {
    const section = beforeById.get(id)!;
    items.push({ sectionId: id, kind: 'removed', title: describeTitle(section), details: [] });
  }
  return items;
}

const VERBS: Record<ChangeKind, string> = {
  added: 'Added',
  removed: 'Removed',
  updated: 'Edited',
  moved: 'Moved',
};

/** One line for history lists: "Edited Opening hours; Added Text: Holiday pies". */
export function summarizeChanges(items: ChangeItem[]): string {
  if (!items.length) return 'No changes';
  const parts = items.slice(0, 3).map((i) => `${VERBS[i.kind]} ${i.title}`);
  if (items.length > 3) parts.push(`and ${items.length - 3} more`);
  return parts.join('; ');
}
