import { useState } from 'react';
import type { RevisionDTO, RevisionSource } from '@site-studio/shared';
import { relativeTime } from '../lib/format';
import { usePage, useRestore, useRevisions, useUndo } from '../queries';
import { useUi } from '../ui';
import { ChangeList } from './ChangeList';

const SOURCE: Record<RevisionSource, { icon: string; label: string }> = {
  seed: { icon: '★', label: 'Starting page' },
  manual: { icon: '✎', label: 'You' },
  assistant: { icon: '✦', label: 'Assistant' },
  undo: { icon: '↶', label: 'Undo' },
  restore: { icon: '⟲', label: 'Restore' },
};

export function HistoryPanel() {
  const page = usePage().data;
  const history = useRevisions();
  const revisions = history.data?.pages.flat() ?? [];
  if (!page) return null;
  return (
    <div className="history">
      <p className="history__intro">Every change is saved here. Undo a single change, or put the whole page back the way it was at any point.</p>
      {history.isPending && <p className="history__intro">Loading…</p>}
      <ol className="history__list">
        {revisions.map((r) => (
          <HistoryItem key={r.id} revision={r} isCurrent={r.version === page.version} />
        ))}
      </ol>
      {history.hasNextPage && (
        <button type="button" className="btn btn--small btn--ghost history__more" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          {history.isFetchingNextPage ? 'Loading…' : 'Load older changes'}
        </button>
      )}
    </div>
  );
}

function HistoryItem({ revision, isCurrent }: { revision: RevisionDTO; isCurrent: boolean }) {
  const { showOnPage } = useUi();
  const undo = useUndo();
  const restore = useRestore();
  const [open, setOpen] = useState(false);
  const busy = undo.isPending || restore.isPending;
  const source = SOURCE[revision.source];
  const undone = revision.revertedByRevisionId !== null;

  return (
    <li className={`history__item history__item--${revision.source} ${undone ? 'is-undone' : ''}`}>
      <span className="history__icon" aria-hidden>
        {source.icon}
      </span>
      <div className="history__main">
        <div className="history__meta">
          <span>{source.label}</span> · <time dateTime={revision.createdAt}>{relativeTime(revision.createdAt)}</time> · v{revision.version}
          {isCurrent && <span className="pill pill--current">Current</span>}
          {undone && <span className="pill pill--undone">Undone</span>}
        </div>
        <button type="button" className="history__summary" aria-expanded={open} onClick={() => setOpen(!open)} disabled={!revision.changes.length}>
          {revision.summary}
        </button>
        {open && <ChangeList changes={revision.changes} onShow={(id) => showOnPage([id], revision.source)} />}
        <div className="history__actions">
          {revision.source !== 'seed' &&
            (undone ? (
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => undo.mutate(revision.revertedByRevisionId!)}>
                Redo
              </button>
            ) : (
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => undo.mutate(revision.id)}>
                ↶ Undo this change
              </button>
            ))}
          {!isCurrent && (
            <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => restore.mutate(revision.id)}>
              ⟲ Go back to this version
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
