/**
 * The assistant's tools. Four map 1:1 onto the page ops that manual editing
 * uses; the fifth only records a request for a developer. Tool inputs are
 * validated with zod and translated into ops — the model never touches the
 * page directly.
 */
import type OpenAI from 'openai';
import { z } from 'zod';
import { SECTION_TYPES, formatIssues, type Op } from '@site-studio/shared';

type Tool = OpenAI.Responses.FunctionTool;

const sectionId = z.string().min(1);
const props = z.record(z.string(), z.unknown());

export const toolInputSchemas = {
  update_section: z.strictObject({ section_id: sectionId, changes: props }),
  add_section: z.strictObject({
    section_type: z.enum(SECTION_TYPES),
    props: props.optional(),
    position: z.number().int().min(0).optional(),
  }),
  remove_section: z.strictObject({ section_id: sectionId }),
  move_section: z.strictObject({ section_id: sectionId, to_position: z.number().int().min(0) }),
  note_unsupported_request: z.strictObject({ request: z.string().min(1).max(500) }),
};

export const TOOLS: Tool[] = [
  {
    type: 'function',
    strict: false,
    name: 'update_section',
    description:
      'Change some props of one existing section. Only include the props you are changing. Nested objects merge; lists are replaced whole.',
    parameters: {
      type: 'object',
      properties: {
        section_id: { type: 'string', description: 'id of the section, from <current_page>' },
        changes: { type: 'object', description: 'The props to change, following that section type’s schema' },
      },
      required: ['section_id', 'changes'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    strict: false,
    name: 'add_section',
    description:
      'Add a new section. Props you leave out use the type’s defaults; set every prop that matters so no default text is left showing.',
    parameters: {
      type: 'object',
      properties: {
        section_type: { type: 'string', enum: SECTION_TYPES },
        props: { type: 'object', description: 'Props for the new section, following that type’s schema' },
        position: {
          type: 'integer',
          minimum: 0,
          description: '0-based position for the new section. Omit to add it at the bottom.',
        },
      },
      required: ['section_type', 'props'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    strict: false,
    name: 'remove_section',
    description: 'Remove a section from the page.',
    parameters: {
      type: 'object',
      properties: { section_id: { type: 'string' } },
      required: ['section_id'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    strict: false,
    name: 'move_section',
    description: 'Move a section to a new 0-based position (0 = top of the page).',
    parameters: {
      type: 'object',
      properties: { section_id: { type: 'string' }, to_position: { type: 'integer', minimum: 0 } },
      required: ['section_id', 'to_position'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    strict: false,
    name: 'note_unsupported_request',
    description:
      'Record a request the editor cannot do (it needs a developer), so the product team sees it. Does not change the page.',
    parameters: {
      type: 'object',
      properties: { request: { type: 'string', description: 'Short description of what she wanted' } },
      required: ['request'],
      additionalProperties: false,
    },
  },
];

export type ParsedToolCall =
  | { kind: 'op'; op: Op }
  | { kind: 'unsupported'; request: string }
  | { kind: 'error'; message: string };

export function parseToolCall(name: string, input: unknown): ParsedToolCall {
  const fail = (error: z.ZodError): ParsedToolCall => ({ kind: 'error', message: formatIssues(error) });

  switch (name) {
    case 'update_section': {
      const r = toolInputSchemas.update_section.safeParse(input);
      if (!r.success) return fail(r.error);
      return { kind: 'op', op: { op: 'update_section', sectionId: r.data.section_id, props: r.data.changes } };
    }
    case 'add_section': {
      const r = toolInputSchemas.add_section.safeParse(input);
      if (!r.success) return fail(r.error);
      const { section_type, props, position } = r.data;
      return { kind: 'op', op: { op: 'add_section', sectionType: section_type, props, index: position } };
    }
    case 'remove_section': {
      const r = toolInputSchemas.remove_section.safeParse(input);
      if (!r.success) return fail(r.error);
      return { kind: 'op', op: { op: 'remove_section', sectionId: r.data.section_id } };
    }
    case 'move_section': {
      const r = toolInputSchemas.move_section.safeParse(input);
      if (!r.success) return fail(r.error);
      return { kind: 'op', op: { op: 'move_section', sectionId: r.data.section_id, toIndex: r.data.to_position } };
    }
    case 'note_unsupported_request': {
      const r = toolInputSchemas.note_unsupported_request.safeParse(input);
      if (!r.success) return fail(r.error);
      return { kind: 'unsupported', request: r.data.request };
    }
    default:
      return { kind: 'error', message: `Unknown tool "${name}"` };
  }
}
