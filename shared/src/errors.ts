import type { z } from 'zod';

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
