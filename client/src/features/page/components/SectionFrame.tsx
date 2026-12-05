import type { ReactNode, Ref } from 'react';
import type { Highlight } from '../../../stores/highlight';
import { cn } from '../../../utils/cn';

const BADGE: Partial<Record<Highlight['source'], string>> = {
  assistant: '✦ Changed by assistant',
  undo: '↶ Undone',
  restore: '⟲ Restored',
  manual: 'Changed',
};

interface Props {
  ref: Ref<HTMLDivElement>;
  label: string;
  typeLabel: string;
  active: boolean;
  highlight: Highlight | null;
  onEdit: () => void;
  children: ReactNode;
}

/** The tappable outline around one section on the canvas. */
export function SectionFrame({ ref, label, typeLabel, active, highlight, onEdit, children }: Props) {
  const badge = highlight && BADGE[highlight.source];
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Edit ${label}`}
      className={cn('frame', active && 'is-active', highlight && `is-highlighted is-highlighted--${highlight.source}`)}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEdit();
        }
      }}
    >
      <span className="frame__label">
        {active ? 'Editing' : 'Tap to edit'} · {typeLabel}
      </span>
      {badge && <span className="frame__badge">{badge}</span>}
      {children}
    </div>
  );
}
