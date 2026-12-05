import { useState } from 'react';
import type { RevisionDTO, RevisionSource } from '@site-studio/shared';
import { Button, Pill } from '../../../components/ui';
import { showOnPage } from '../../../stores/highlight';
import { cn } from '../../../utils/cn';
import { relativeTime } from '../../../utils/format';
import { useRestore, useRevisions, useUndo } from '../api/history';
import { ChangeList } from './ChangeList';

const SOURCE: Record<RevisionSource, { icon: string; label: string }> = {
  seed: { icon: '★', label: 'Starting page' },
  manual: { icon: '✎', label: 'You' },
  assistant: { icon: '✦', label: 'Assistant' },
  undo: { icon: '↶', label: 'Undo' },
  restore: { icon: '⟲', label: 'Restore' },
};

export function HistoryPanel() {
  const history = useRevisions();
  const revisions = history.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="history">
      <p className="history__intro">Every change is saved here. Undo a single change, or put the whole page back the way it was at any point.</p>
      {history.isPending && <p className="history__intro">Loading…</p>}
      <ol className="history__list">
        {revisions.map((r, i) => (
          // Newest first, so the first one is the current version of the page.
          <HistoryItem key={r.id} revision={r} isCurrent={i === 0} />
        ))}
      </ol>
      {history.hasNextPage && (
        <Button size="sm" variant="ghost" className="history__more" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          {history.isFetchingNextPage ? 'Loading…' : 'Load older changes'}
        </Button>
      )}
    </div>
  );
}

function HistoryItem({ revision, isCurrent }: { revision: RevisionDTO; isCurrent: boolean }) {
  const undo = useUndo();
  const restore = useRestore();
  const [open, setOpen] = useState(false);
  const busy = undo.isPending || restore.isPending;
  const source = SOURCE[revision.source];
  const undone = revision.revertedByRevisionId !== null;

  return (
    <li className={cn('history__item', `history__item--${revision.source}`, undone && 'is-undone')}>
      <span className="history__icon" aria-hidden>
        {source.icon}
      </span>
      <div className="history__main">
        <div className="history__meta">
          <span>{source.label}</span> · <time dateTime={revision.createdAt}>{relativeTime(revision.createdAt)}</time> · v{revision.version}
          {isCurrent && <Pill tone="current">Current</Pill>}
          {undone && <Pill tone="undone">Undone</Pill>}
        </div>
        <button type="button" className="history__summary" aria-expanded={open} onClick={() => setOpen(!open)} disabled={!revision.changes.length}>
          {revision.summary}
        </button>
        {open && <ChangeList changes={revision.changes} onShow={(id) => showOnPage([id], revision.source)} />}
        <div className="history__actions">
          {revision.source !== 'seed' &&
            (undone ? (
              <Button size="sm" disabled={busy} onClick={() => undo.mutate(revision.revertedByRevisionId!)}>
                Redo
              </Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => undo.mutate(revision.id)}>
                ↶ Undo this change
              </Button>
            ))}
          {!isCurrent && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => restore.mutate(revision.id)}>
              ⟲ Go back to this version
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
