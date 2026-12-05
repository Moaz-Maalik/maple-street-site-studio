/**
 * Shared by every mutation that changes the page (manual edits, undo, restore).
 * They all use the same key (for the "Saving…" indicator) and the same scope,
 * so they reach the server one at a time and in order.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { CommitResponse } from '@site-studio/shared';
import { PAGE_ID, queryKeys } from './query-keys';

export const pageWriteOptions = {
  mutationKey: ['write', PAGE_ID],
  scope: { id: `write-${PAGE_ID}` },
};

/** After a saved write: take the server's page and mark the history as out of date. */
export function onPageWritten(queryClient: QueryClient, res: CommitResponse) {
  // If a newer edit is still waiting to be saved, keep showing it; its own response comes next.
  // (This write still counts as in progress while this runs, hence <= 1.)
  if (queryClient.isMutating({ mutationKey: pageWriteOptions.mutationKey }) <= 1) {
    queryClient.setQueryData(queryKeys.page, res.page);
  }
  if (res.revision) void queryClient.invalidateQueries({ queryKey: queryKeys.revisions });
}
