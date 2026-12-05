import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatMessageDTO } from '@site-studio/shared';
import { api, errorMessage } from '../../../lib/api-client';
import { PAGE_ID, queryKeys } from '../../../lib/query-keys';
import { showOnPage } from '../../../stores/highlight';
import { toast } from '../../../stores/toasts';

export const useMessages = () => useQuery({ queryKey: queryKeys.messages, queryFn: () => api.messages(PAGE_ID) });

/**
 * One assistant turn. Deliberately not queued with page writes: the assistant can
 * take several seconds, and her own edits shouldn't wait behind it. The server
 * applies the assistant's changes on top of whatever was saved meanwhile.
 */
export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => api.chat(PAGE_ID, text),
    onMutate: (text) => {
      // Show her message straight away.
      const mine: ChatMessageDTO = { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString(), change: null };
      queryClient.setQueryData<ChatMessageDTO[]>(queryKeys.messages, (all = []) => [...all, mine]);
      return { tempId: mine.id };
    },
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.messages, res.messages);
      queryClient.setQueryData(queryKeys.page, res.page);
      if (res.revision) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.revisions });
        showOnPage(res.revision.changes.map((c) => c.sectionId), 'assistant');
      }
    },
    onError: (error, _text, context) => {
      queryClient.setQueryData<ChatMessageDTO[]>(queryKeys.messages, (all = []) => all.filter((m) => m.id !== context?.tempId));
      toast.error(errorMessage(error));
    },
  });
}
