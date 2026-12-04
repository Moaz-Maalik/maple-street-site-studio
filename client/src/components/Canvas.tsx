import { Fragment, useEffect, useRef } from 'react';
import { getDefinition, sectionTitle, type PageDoc } from '@site-studio/shared';
import { SectionView } from '../site/views';
import type { Highlight } from '../ui';

interface Props {
  doc: PageDoc;
  activeId: string | null;
  highlight: Highlight | null;
  onEdit: (sectionId: string) => void;
  onAdd: (index: number) => void;
}

const HIGHLIGHT_LABEL: Record<string, string> = {
  assistant: '✦ Changed by assistant',
  undo: '↶ Undone',
  restore: '⟲ Restored',
  manual: 'Changed',
  seed: '',
};

export function Canvas({ doc, activeId, highlight, onEdit, onAdd }: Props) {
  const refs = useRef(new Map<string, HTMLDivElement>());

  // Scroll the first highlighted (or newly active) section into view.
  useEffect(() => {
    const id = highlight?.ids.find((i) => refs.current.has(i));
    if (id) refs.current.get(id)!.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlight]);
  useEffect(() => {
    if (activeId) refs.current.get(activeId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeId]);

  return (
    <div className="site" aria-label="Your page">
      {doc.sections.map((section, index) => {
        const highlighted = highlight?.ids.includes(section.id);
        const label = `${getDefinition(section.type).label}: ${sectionTitle(section)}`;
        return (
          <Fragment key={section.id}>
            <AddSlot onClick={() => onAdd(index)} />
            <div
              ref={(el) => {
                if (el) refs.current.set(section.id, el);
                else refs.current.delete(section.id);
              }}
              role="button"
              tabIndex={0}
              aria-label={`Edit ${label}`}
              className={[
                'frame',
                activeId === section.id ? 'is-active' : '',
                highlighted ? `is-highlighted is-highlighted--${highlight!.source}` : '',
              ].join(' ')}
              key={highlighted ? `${section.id}-${highlight!.key}` : section.id}
              onClick={() => onEdit(section.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onEdit(section.id);
                }
              }}
            >
              <span className="frame__label">
                {activeId === section.id ? 'Editing' : 'Tap to edit'} · {getDefinition(section.type).label}
              </span>
              {highlighted && HIGHLIGHT_LABEL[highlight!.source] && (
                <span className="frame__badge">{HIGHLIGHT_LABEL[highlight!.source]}</span>
              )}
              <SectionView section={section} />
            </div>
          </Fragment>
        );
      })}
      <AddSlot onClick={() => onAdd(doc.sections.length)} last />
      {doc.sections.length === 0 && <p className="site__empty">Your page is empty. Add a section to get started.</p>}
    </div>
  );
}

function AddSlot({ onClick, last }: { onClick: () => void; last?: boolean }) {
  return (
    <div className={`add-slot ${last ? 'add-slot--last' : ''}`}>
      <button type="button" onClick={onClick}>
        + Add section{last ? '' : ' here'}
      </button>
    </div>
  );
}
