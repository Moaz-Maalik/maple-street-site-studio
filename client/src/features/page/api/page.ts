import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyOps, type Op, type PageDTO } from '@site-studio/shared';
import { api, errorMessage } from '../../../lib/api-client';
import { onPageWritten, pageWriteOptions } from '../../../lib/page-writes';
import { PAGE_ID, queryKeys } from '../../../lib/query-keys';
import { toast } from '../../../stores/toasts';

export const usePage = () => useQuery({ queryKey: queryKeys.page, queryFn: () => api.page(PAGE_ID) });

/** True while any change to the page is still on its way to the server. */
export const useIsSaving = () => useIsMutating({ mutationKey: pageWriteOptions.mutationKey }) > 0;

/** Manual edits: show the result immediately, then save. */
export function useApplyOps() {
  const queryClient = useQueryClient();
  return useMutation({
    ...pageWriteOptions,
    mutationFn: (ops: Op[]) => api.ops(PAGE_ID, ops),
    onMutate: async (ops) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.page });
      // Same function the server runs, so the guess matches what gets saved. Throws if an op breaks a rule.
      queryClient.setQueryData<PageDTO>(queryKeys.page, (page) => page && { ...page, doc: applyOps(page.doc, ops).doc });
    },
    onSuccess: (res) => onPageWritten(queryClient, res),
    onError: (error) => {
      toast.error(`Couldn’t save that change. ${errorMessage(error)}`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.page }); // drop the guess, show what's really saved
    },
  });
}
