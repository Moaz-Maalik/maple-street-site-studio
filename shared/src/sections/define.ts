import type { z } from 'zod';

interface BaseField {
  key: string;
  label: string;
  help?: string;
}

/** One field in the edit form. Also used to name things in "what changed" lists. */
export type FieldSpec =
  | (BaseField & { kind: 'text' | 'textarea'; placeholder?: string })
  | (BaseField & { kind: 'time' })
  | (BaseField & { kind: 'checkbox' })
  | (BaseField & { kind: 'select'; options: { value: string; label: string }[] })
  | (BaseField & { kind: 'group'; fields: FieldSpec[]; layout?: 'row' })
  | (BaseField & {
      kind: 'list';
      itemLabel: string;
      /** Key used to name an item in change summaries ("Added: Pumpkin pie"). */
      itemTitleKey?: string;
      fields: FieldSpec[];
      newItem: Record<string, unknown>;
      maxItems: number;
      minItems?: number;
    });

export interface SectionDefinition<S extends z.ZodObject = z.ZodObject> {
  /** Name shown to the owner ("Opening hours"). */
  label: string;
  /** Shown in the "add a section" picker and in the assistant's catalog. */
  description: string;
  /** Optional cap on how many of this type a page may have. */
  maxPerPage?: number;
  schema: S;
  defaults: z.infer<S>;
  fields: FieldSpec[];
  /** Short name for one specific section, e.g. its heading. */
  title?: (props: z.infer<S>) => string;
}

/** Checks a definition's defaults and title against its own schema. */
export function defineSection<S extends z.ZodObject>(def: SectionDefinition<S>): SectionDefinition<S> {
  return def;
}
