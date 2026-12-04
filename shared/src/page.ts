import { z } from 'zod';
import {
  SECTION_TYPES,
  getDefinition,
  isSectionType,
  type Section,
  type SectionType,
} from './sections';

/** Bump when the stored document shape changes, and add a migration. */
export const PAGE_SCHEMA_VERSION = 1;
export const MAX_SECTIONS = 30;

export interface PageDoc {
  schemaVersion: typeof PAGE_SCHEMA_VERSION;
  sections: Section[];
}

export const sectionIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/i, 'Section ids are short letters, numbers, - or _');

/** Thrown when a change would break the schema or the page rules. */
export class ValidationError extends Error {
  override name = 'ValidationError';
}

/** "days.monday.open: Use a 24-hour time…" — readable by people and by the model. */
export function formatIssues(error: z.ZodError, prefix = ''): string {
  return error.issues
    .map((issue) => {
      const path = [prefix, ...issue.path.map(String)].filter(Boolean).join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('\n');
}

/** Map of "items.2.name" → message, for showing errors next to form fields. */
export function issuesByPath(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.');
    out[key] ??= issue.message;
  }
  return out;
}

export function validateSectionProps(type: SectionType, props: unknown) {
  return getDefinition(type).schema.safeParse(props);
}

export function countOfType(doc: PageDoc, type: SectionType): number {
  return doc.sections.filter((s) => s.type === type).length;
}

/**
 * Full integrity check of a page document. Every write path calls this
 * before persisting, so a bug in any single op can't store a broken page.
 */
export function validatePageDoc(input: unknown): PageDoc {
  const shape = z.strictObject({
    schemaVersion: z.literal(PAGE_SCHEMA_VERSION),
    sections: z
      .array(
        z.strictObject({
          id: sectionIdSchema,
          type: z.enum(SECTION_TYPES),
          props: z.unknown(),
        }),
      )
      .max(MAX_SECTIONS, `A page can have at most ${MAX_SECTIONS} sections`),
  });
  const parsed = shape.safeParse(input);
  if (!parsed.success) throw new ValidationError(formatIssues(parsed.error));

  const seen = new Set<string>();
  const sections: Section[] = [];
  for (const raw of parsed.data.sections) {
    if (seen.has(raw.id)) throw new ValidationError(`Duplicate section id "${raw.id}"`);
    seen.add(raw.id);
    if (!isSectionType(raw.type)) throw new ValidationError(`Unknown section type "${raw.type}"`);
    const props = validateSectionProps(raw.type, raw.props);
    if (!props.success) {
      throw new ValidationError(formatIssues(props.error, `${raw.id}.props`));
    }
    sections.push({ id: raw.id, type: raw.type, props: props.data } as Section);
  }

  const doc: PageDoc = { schemaVersion: PAGE_SCHEMA_VERSION, sections };
  for (const type of SECTION_TYPES) {
    const max = getDefinition(type).maxPerPage;
    if (max !== undefined && countOfType(doc, type) > max) {
      throw new ValidationError(
        `A page can only have ${max} "${getDefinition(type).label}" section${max === 1 ? '' : 's'}`,
      );
    }
  }
  return doc;
}
