import { z } from 'zod';

const INVALID_ID = { error: 'Invalid change id' };

export const revisionParams = z.object({
  pageId: z.string(),
  revisionId: z.coerce.number(INVALID_ID).int(INVALID_ID).positive(INVALID_ID),
});

export const listRevisionsQuery = z.object({
  /** Return revisions older than this version (the next page of history). */
  before: z.coerce.number().int().positive().optional(),
});
