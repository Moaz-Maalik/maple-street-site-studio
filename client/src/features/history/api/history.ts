import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../../lib/api-client';
import { onPageWritten, pageWriteOptions } from '../../../lib/page-writes';
import { PAGE_ID, queryKeys } from '../../../lib/query-keys';
import { showOnPage } from '../../../stores/highlight';
import { toast } from '../../../stores/toasts';

/** Must match the server's page size for GET /revisions. */
const PAGE_SIZE = 50;

/** Every change to the page, newest first, 50 at a time. */
export const useRevisions = () =>
  useInfiniteQuery({
    queryKey: queryKeys.revisions,
    queryFn: ({ pageParam }) => api.revisions(PAGE_ID, pageParam),
    initialPageParam: undefined as number | undefined,
    // A full page means there may be older ones: ask for the versions before the last one we got.
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? undefined : last.at(-1)!.version),
  });

function useRevisionAction(action: 'undo' | 'restore') {
  const queryClient = useQueryClient();
  return useMutation({
    ...pageWriteOptions,
    mutationFn: (revisionId: number) => api[action](PAGE_ID, revisionId),
    onSuccess: (res) => {
      onPageWritten(queryClient, res);
      // Chat change cards show "Undone", so they need refreshing too.
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages });
      if (res.revision) showOnPage(res.revision.changes.map((c) => c.sectionId), res.revision.source);
      else toast.info('The page already looks like that.');
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

/** Undo one change (or redo, when given the id of an undo). */
export const useUndo = () => useRevisionAction('undo');

/** Put the whole page back to a version, saved as a new change. */
export const useRestore = () => useRevisionAction('restore');
