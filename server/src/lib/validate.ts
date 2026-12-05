import type { z } from 'zod';
import { formatIssues } from '@site-studio/shared';
import { badRequest } from './errors';

/** Checks request input against a schema. Bad input becomes a 400 with a readable message. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw badRequest(formatIssues(result.error));
  return result.data;
}
