import type { RevisionDTO } from '@site-studio/shared';
import { Button } from '../../../components/ui';
import { showOnPage } from '../../../stores/highlight';
import { cn } from '../../../utils/cn';
import { useUndo } from '../api/history';
import { ChangeList } from './ChangeList';

/** What one change did, with Undo (or Redo once undone). Shown under each assistant reply. */
export function ChangeCard({ revision }: { revision: RevisionDTO }) {
  const undo = useUndo();
  const undone = revision.revertedByRevisionId !== null;
  return (
    <div className={cn('change-card', undone && 'is-undone')}>
      <ChangeList changes={revision.changes} onShow={(id) => showOnPage([id], 'assistant')} />
      <div className="change-card__actions">
        {undone ? (
          <>
            <span className="change-card__status">Undone</span>
            <Button size="sm" disabled={undo.isPending} onClick={() => undo.mutate(revision.revertedByRevisionId!)}>
              Redo
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={undo.isPending} onClick={() => undo.mutate(revision.id)}>
            ↶ Undo
          </Button>
        )}
      </div>
    </div>
  );
}
