import type { ReactNode } from 'react';
import { IconButton } from '../../components/ui';
import { cn } from '../../utils/cn';

export type PanelTab = 'assistant' | 'history';

interface Props {
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  /** Phones only: the panel is a bottom sheet that opens and closes. */
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** The right-hand panel on desktop, a bottom sheet on phones. */
export function SidePanel({ tab, onTabChange, open, onClose, children }: Props) {
  return (
    <aside className={cn('panel', open && 'is-open')} aria-label="Assistant and history">
      <div className="panel__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'assistant'} onClick={() => onTabChange('assistant')}>
          ✦ Assistant
        </button>
        <button type="button" role="tab" aria-selected={tab === 'history'} onClick={() => onTabChange('history')}>
          History
        </button>
        <IconButton label="Close" className="panel__close" onClick={onClose}>
          ✕
        </IconButton>
      </div>
      <div className="panel__body">{children}</div>
    </aside>
  );
}
