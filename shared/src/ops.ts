/**
 * The only four ways a page can change. Manual edits and the AI assistant
 * both go through applyOp(), so they share one set of rules.
 */
import { z } from 'zod';
import { ValidationError, formatIssues } from './errors';
import {
  MAX_SECTIONS,
  countOfType,
  sectionIdSchema,
  validateSectionProps,
  type PageDoc,
} from './page';
import { SECTION_TYPES, getDefinition, type Section } from './sections';
import { clamp, deepEqual, deepMerge, randomId } from './utils';

const propsPatch = z.record(z.string(), z.unknown());

export const opSchema = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('update_section'),
    sectionId: z.string(),
    props: propsPatch,
  }),
  z.strictObject({
    op: z.literal('add_section'),
    sectionType: z.enum(SECTION_TYPES),
    /** Assigned by applyOp when missing; stored so replays are deterministic. */
    sectionId: sectionIdSchema.optional(),
    props: propsPatch.optional(),
    /** 0-based position. Omit to add at the end. */
    index: z.number().int().min(0).optional(),
  }),
  z.strictObject({
    op: z.literal('remove_section'),
    sectionId: z.string(),
  }),
  z.strictObject({
    op: z.literal('move_section'),
    sectionId: z.string(),
    toIndex: z.number().int().min(0),
  }),
]);

export type Op = z.infer<typeof opSchema>;
export type OpName = Op['op'];

/** An op as it was actually applied (add_section always has its id). */
export type AppliedOp = Op;

function findIndex(doc: PageDoc, sectionId: string): number {
  const index = doc.sections.findIndex((s) => s.id === sectionId);
  if (index === -1) throw new ValidationError(`There is no section with id "${sectionId}"`);
  return index;
}

/**
 * Apply one op. Pure: never mutates `doc`. Throws ValidationError with a
 * readable message when the op would break the schema or a page rule.
 */
export function applyOp(doc: PageDoc, input: Op): { doc: PageDoc; op: AppliedOp } {
  const parsedOp = opSchema.safeParse(input);
  if (!parsedOp.success) throw new ValidationError(formatIssues(parsedOp.error));
  const op = parsedOp.data;
  const sections = [...doc.sections];

  switch (op.op) {
    case 'update_section': {
      const index = findIndex(doc, op.sectionId);
      const current = sections[index]!;
      const merged = deepMerge(current.props as Record<string, unknown>, op.props);
      const result = validateSectionProps(current.type, merged);
      if (!result.success) throw new ValidationError(formatIssues(result.error, 'props'));
      sections[index] = { ...current, props: result.data } as Section;
      return { doc: { ...doc, sections }, op };
    }

    case 'add_section': {
      const def = getDefinition(op.sectionType);
      if (doc.sections.length >= MAX_SECTIONS) {
        throw new ValidationError(`A page can have at most ${MAX_SECTIONS} sections`);
      }
      if (def.maxPerPage !== undefined && countOfType(doc, op.sectionType) >= def.maxPerPage) {
        throw new ValidationError(
          `The page already has ${def.maxPerPage === 1 ? 'a' : def.maxPerPage} "${def.label}" section${def.maxPerPage === 1 ? '' : 's'}, which is the limit`,
        );
      }
      const sectionId = op.sectionId ?? randomId(op.sectionType);
      if (doc.sections.some((s) => s.id === sectionId)) {
        throw new ValidationError(`A section with id "${sectionId}" already exists`);
      }
      const merged = deepMerge(structuredClone(def.defaults), op.props ?? {});
      const result = validateSectionProps(op.sectionType, merged);
      if (!result.success) throw new ValidationError(formatIssues(result.error, 'props'));
      const index = clamp(op.index ?? sections.length, 0, sections.length);
      sections.splice(index, 0, { id: sectionId, type: op.sectionType, props: result.data } as Section);
      return { doc: { ...doc, sections }, op: { ...op, sectionId, index } };
    }

    case 'remove_section': {
      const index = findIndex(doc, op.sectionId);
      sections.splice(index, 1);
      return { doc: { ...doc, sections }, op };
    }

    case 'move_section': {
      const from = findIndex(doc, op.sectionId);
      if (op.toIndex > sections.length - 1) {
        throw new ValidationError(
          `toIndex ${op.toIndex} is out of range; the page has ${sections.length} sections (0-${sections.length - 1})`,
        );
      }
      const [moved] = sections.splice(from, 1);
      sections.splice(op.toIndex, 0, moved!);
      return { doc: { ...doc, sections }, op };
    }
  }
}

/** Apply ops in order; all-or-nothing. */
export function applyOps(doc: PageDoc, ops: Op[]): { doc: PageDoc; ops: AppliedOp[] } {
  let current = doc;
  const applied: AppliedOp[] = [];
  for (const op of ops) {
    const result = applyOp(current, op);
    current = result.doc;
    applied.push(result.op);
  }
  return { doc: current, ops: applied };
}

export function docsEqual(a: PageDoc, b: PageDoc): boolean {
  return deepEqual(a, b);
}
