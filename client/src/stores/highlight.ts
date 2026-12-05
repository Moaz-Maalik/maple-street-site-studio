/** Which sections glow on the page (after an assistant change, an undo, or "show me"). */
import { create } from 'zustand';
import type { RevisionSource } from '@site-studio/shared';

export interface Highlight {
  ids: string[];
  source: RevisionSource;
  /** Changes on every call, so highlighting the same section again restarts the animation. */
  key: number;
}

export const useHighlight = create<{ highlight: Highlight | null }>()(() => ({ highlight: null }));

let timer: ReturnType<typeof setTimeout> | undefined;

/** Highlight these sections and scroll to them; the highlight fades after 6 s. */
export function showOnPage(ids: string[], source: RevisionSource = 'assistant') {
  if (!ids.length) return;
  clearTimeout(timer);
  useHighlight.setState({ highlight: { ids, source, key: Date.now() } });
  timer = setTimeout(() => useHighlight.setState({ highlight: null }), 6000);
}
