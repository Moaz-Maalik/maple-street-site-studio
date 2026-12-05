import { useRef } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { ChatMessageDTO, Paginated } from '@site-studio/shared';
import { api, errorMessage } from '../../../lib/api-client';
import { PAGE_ID, queryKeys } from '../../../lib/query-keys';
import { showOnPage } from '../../../stores/highlight';
import { toast } from '../../../stores/toasts';

/** Loaded chat pages: pages[0] is the latest, each page is in chat order (oldest first). */
type ChatPages = InfiniteData<Paginated<ChatMessageDTO>, number | undefined>;

/** The chat, 50 messages at a time. `messages` is in chat order; `fetchNextPage` loads earlier ones. */
export const useMessages = () =>
  useInfiniteQuery({
    queryKey: queryKeys.messages,
    queryFn: ({ pageParam }) => api.messages(PAGE_ID, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    select: (data) => data.pages.toReversed().flatMap((page) => page.items),
  });

/** Changes the latest page of the chat (where new messages go). */
function updateLatest(pages: ChatPages | undefined, update: (latest: ChatMessageDTO[]) => ChatMessageDTO[]): ChatPages {
  if (!pages) return { pages: [{ items: update([]), nextBefore: null }], pageParams: [undefined] };
  const [latest, ...older] = pages.pages;
  return { ...pages, pages: [{ items: update(latest?.items ?? []), nextBefore: latest?.nextBefore ?? null }, ...older] };
}

/**
 * One assistant turn. Deliberately not queued with page writes: the assistant can
 * take several seconds, and her own edits shouldn't wait behind it. The server
 * applies the assistant's changes on top of whatever was saved meanwhile.
 */
export function useSendMessage() {
  const queryClient = useQueryClient();
  // The request key of the last message sent, until it succeeds. If it failed, sending the
  // same text again reuses the key: had the first request reached the server after all,
  // the server returns that result instead of making the change twice.
  const attempt = useRef<{ text: string; requestId: string } | null>(null);

  return useMutation({
    mutationFn: (text: string) => {
      if (attempt.current?.text !== text) attempt.current = { text, requestId: crypto.randomUUID() };
      return api.chat(PAGE_ID, text, attempt.current.requestId);
    },
    onMutate: (text) => {
      // Show her message straight away.
      const mine: ChatMessageDTO = { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString(), change: null };
      queryClient.setQueryData<ChatPages>(queryKeys.messages, (pages) => updateLatest(pages, (latest) => [...latest, mine]));
      return { tempId: mine.id };
    },
    onSuccess: (res, _text, context) => {
      attempt.current = null;
      // Swap the temporary message for the saved ones. A retried request can return
      // messages the chat already reloaded, so those aren't added twice.
      const saved = new Set(res.newMessages.map((m) => m.id));
      queryClient.setQueryData<ChatPages>(queryKeys.messages, (pages) =>
        updateLatest(pages, (latest) => [
          ...latest.filter((m) => m.id !== context.tempId && !saved.has(m.id)),
          ...res.newMessages,
        ]),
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
