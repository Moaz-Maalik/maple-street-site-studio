import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { ChatMessageDTO } from '@site-studio/shared';
import { api, errorMessage } from '../../../lib/api-client';
import { PAGE_ID, queryKeys } from '../../../lib/query-keys';
import { showOnPage } from '../../../stores/highlight';
import { toast } from '../../../stores/toasts';

/** Must match the server's page size for GET /messages. */
const PAGE_SIZE = 50;

/** Loaded chat pages: pages[0] is the latest, each page is in chat order (oldest first). */
type ChatPages = InfiniteData<ChatMessageDTO[], number | undefined>;

/** The chat, 50 messages at a time. `messages` is in chat order; `fetchNextPage` loads earlier ones. */
export const useMessages = () =>
  useInfiniteQuery({
    queryKey: queryKeys.messages,
    queryFn: ({ pageParam }) => api.messages(PAGE_ID, pageParam),
    initialPageParam: undefined as number | undefined,
    // A full page means there may be earlier messages: ask for the ones before the oldest we have.
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? undefined : last[0]!.id),
    select: (data) => data.pages.toReversed().flat(),
  });

/** Changes the latest page of the chat (where new messages go). */
function updateLatest(pages: ChatPages | undefined, update: (latest: ChatMessageDTO[]) => ChatMessageDTO[]): ChatPages {
  if (!pages) return { pages: [update([])], pageParams: [undefined] };
  return { ...pages, pages: [update(pages.pages[0] ?? []), ...pages.pages.slice(1)] };
}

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
      queryClient.setQueryData<ChatPages>(queryKeys.messages, (pages) => updateLatest(pages, (latest) => [...latest, mine]));
      return { tempId: mine.id };
    },
    onSuccess: (res, _text, context) => {
      // Swap the temporary message for the saved one, and add the reply.
      queryClient.setQueryData<ChatPages>(queryKeys.messages, (pages) =>
        updateLatest(pages, (latest) => [...latest.filter((m) => m.id !== context.tempId), ...res.newMessages]),
      );
      queryClient.setQueryData(queryKeys.page, res.page);
      if (res.revision) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.revisions });
        showOnPage(res.revision.changes.map((c) => c.sectionId), 'assistant');
      }
    },
    onError: (error, _text, context) => {
      // Drop the temporary message, then reload the chat: if the assistant failed, the
      // server has kept her message and saved a reply saying so.
      queryClient.setQueryData<ChatPages>(queryKeys.messages, (pages) =>
        updateLatest(pages, (latest) => latest.filter((m) => m.id !== context?.tempId)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages });
      toast.error(errorMessage(error));
    },
  });
}
