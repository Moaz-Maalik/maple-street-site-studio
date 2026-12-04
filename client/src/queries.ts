/**
 * Server data, through TanStack Query: one hook per thing the UI reads or does.
 *
 * Reads:  usePage, useMessages, useRevisions (paginated).
 * Writes: useApplyOps (manual edits), useUndo, useRestore, useSendMessage (assistant).
 *
 * All page writes share one mutation scope, so they reach the server one at a
 * time and in order. Manual edits update the screen immediately by running the
 * same applyOps the server runs; the server's copy replaces it when it answers.
 */
import { useInfiniteQuery, useIsMutating, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  SAMPLE_PAGE_ID,
  ValidationError,
  applyOps,
  type ChatMessageDTO,
  type CommitResponse,
  type Op,
  type PageDTO,
} from '@site-studio/shared';
import { ApiError, api } from './api';
import { useUi } from './ui';

/** This demo edits one page. With routing, the id would come from the URL. */
export const PAGE_ID = SAMPLE_PAGE_ID;

/** Must match the server's page size for GET /revisions. */
const REVISIONS_PAGE_SIZE = 50;

export const keys = {
  page: ['page', PAGE_ID],
  messages: ['messages', PAGE_ID],
  revisions: ['revisions', PAGE_ID],
};

/** Every write to the page: same key (for "Saving…") and same scope (so they run one after another). */
const WRITE = { mutationKey: ['write', PAGE_ID], scope: { id: `write-${PAGE_ID}` } };

export function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof ValidationError) return error.message;
  return 'Something went wrong. Please try again.';
}

// ------------------------------------------------------------------ reads

export const usePage = () => useQuery({ queryKey: keys.page, queryFn: () => api.page(PAGE_ID) });

export const useMessages = () => useQuery({ queryKey: keys.messages, queryFn: () => api.messages(PAGE_ID) });

export const useRevisions = () =>
  useInfiniteQuery({
    queryKey: keys.revisions,
    queryFn: ({ pageParam }) => api.revisions(PAGE_ID, pageParam),
    initialPageParam: undefined as number | undefined,
    // A full page means there may be older ones: ask for versions before the last one we got.
    getNextPageParam: (last) => (last.length < REVISIONS_PAGE_SIZE ? undefined : last.at(-1)!.version),
  });

/** True while any change is still on its way to the server. */
export const useIsSaving = () => useIsMutating({ mutationKey: WRITE.mutationKey }) > 0;

// ----------------------------------------------------------------- writes

/** After any saved write: take the server's page, and refresh the history. */
function afterWrite(qc: QueryClient, res: CommitResponse) {
  // If a newer edit is still waiting to be saved, keep showing it; its own response will arrive next.
  // (This write still counts as in progress while this runs, hence <= 1.)
  if (qc.isMutating({ mutationKey: WRITE.mutationKey }) <= 1) qc.setQueryData(keys.page, res.page);
  if (res.revision) void qc.invalidateQueries({ queryKey: keys.revisions });
}

/** Manual edits: show the result immediately, then save. */
export function useApplyOps() {
  const qc = useQueryClient();
  const { pushToast } = useUi();
  return useMutation({
    ...WRITE,
    mutationFn: (ops: Op[]) => api.ops(PAGE_ID, ops),
    onMutate: async (ops) => {
      await qc.cancelQueries({ queryKey: keys.page });
      // Same function the server runs, so the guess matches what gets saved. Throws if an op breaks a rule.
      qc.setQueryData<PageDTO>(keys.page, (page) => page && { ...page, doc: applyOps(page.doc, ops).doc });
    },
    onSuccess: (res) => afterWrite(qc, res),
    onError: (error) => {
      pushToast({ tone: 'error', text: `Couldn’t save that change. ${errorText(error)}` });
      void qc.invalidateQueries({ queryKey: keys.page }); // drop the guess, show what's really saved
    },
  });
}

function useRevisionAction(action: 'undo' | 'restore') {
  const qc = useQueryClient();
  const { pushToast, showOnPage } = useUi();
  return useMutation({
    ...WRITE,
    mutationFn: (revisionId: number) => api[action](PAGE_ID, revisionId),
    onSuccess: (res) => {
      afterWrite(qc, res);
      // Chat change cards show "Undone", so they need refreshing too.
      void qc.invalidateQueries({ queryKey: keys.messages });
      if (res.revision) showOnPage(res.revision.changes.map((c) => c.sectionId), res.revision.source);
      else pushToast({ tone: 'info', text: 'The page already looks like that.' });
    },
    onError: (error) => pushToast({ tone: 'error', text: errorText(error) }),
  });
}

/** Undo one change (or redo, when given the id of an undo). */
export const useUndo = () => useRevisionAction('undo');

/** Put the whole page back to a version, saved as a new change. */
export const useRestore = () => useRevisionAction('restore');

/**
 * One assistant turn. Not in the write scope: the assistant can take several
 * seconds, and her own edits shouldn't wait behind it. The server applies the
 * assistant's ops on top of whatever was saved meanwhile.
 */
export function useSendMessage() {
  const qc = useQueryClient();
  const { pushToast, showOnPage } = useUi();
  return useMutation({
    mutationFn: (text: string) => api.chat(PAGE_ID, text),
    onMutate: (text) => {
      // Show her message straight away.
      const mine: ChatMessageDTO = { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString(), change: null };
      qc.setQueryData<ChatMessageDTO[]>(keys.messages, (all = []) => [...all, mine]);
      return { tempId: mine.id };
    },
    onSuccess: (res) => {
      qc.setQueryData(keys.messages, res.messages);
      qc.setQueryData(keys.page, res.page);
      if (res.revision) {
        void qc.invalidateQueries({ queryKey: keys.revisions });
        showOnPage(res.revision.changes.map((c) => c.sectionId), 'assistant');
      }
    },
    onError: (error, _text, context) => {
      qc.setQueryData<ChatMessageDTO[]>(keys.messages, (all = []) => all.filter((m) => m.id !== context?.tempId));
      pushToast({ tone: 'error', text: errorText(error) });
    },
  });
}
