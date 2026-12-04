/**
 * Screen-only state shared across components: toasts and which sections to
 * highlight. Server data (page, history, chat) lives in TanStack Query, see queries.ts.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RevisionSource } from '@site-studio/shared';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
  action?: { label: string; run: () => void };
}

export interface Highlight {
  ids: string[];
  source: RevisionSource;
  /** Changes on every call, so highlighting the same section again restarts the animation. */
  key: number;
}

interface UiValue {
  toasts: Toast[];
  highlight: Highlight | null;
  pushToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  /** Highlight sections and scroll to them (after an assistant change, an undo, or "Show"). */
  showOnPage: (ids: string[], source?: RevisionSource) => void;
}

const UiContext = createContext<UiValue | null>(null);

export function useUi(): UiValue {
  const value = useContext(UiContext);
  if (!value) throw new Error('useUi must be used inside <UiProvider>');
  return value;
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const nextId = useRef(0);

  const dismissToast = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const pushToast = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = ++nextId.current;
      setToasts((all) => [...all.slice(-2), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), toast.action ? 8000 : 5000);
    },
    [dismissToast],
  );

  const showOnPage = useCallback((ids: string[], source: RevisionSource = 'assistant') => {
    if (ids.length) setHighlight({ ids, source, key: Date.now() });
  }, []);

  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), 6000);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  const value = useMemo(
    () => ({ toasts, highlight, pushToast, dismissToast, showOnPage }),
    [toasts, highlight, pushToast, dismissToast, showOnPage],
  );
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}
