/** Toast notifications. A small store so any code (components or mutation callbacks) can show one. */
import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
  action?: { label: string; run: () => void };
}

interface ToastsState {
  toasts: Toast[];
  dismiss: (id: number) => void;
}

export const useToasts = create<ToastsState>()((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

let nextId = 0;

function push(tone: Toast['tone'], text: string, action?: Toast['action']) {
  const id = ++nextId;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, tone, text, action }] }));
  setTimeout(() => useToasts.getState().dismiss(id), action ? 8000 : 5000);
}

export const toast = {
  info: (text: string, action?: Toast['action']) => push('info', text, action),
  error: (text: string) => push('error', text),
};
