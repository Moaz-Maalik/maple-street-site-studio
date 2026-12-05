import { Fragment, useEffect, useRef } from 'react';
import { getDefinition, sectionTitle, type PageDoc } from '@site-studio/shared';
import { useHighlight } from '../../../stores/highlight';
import { SectionView } from '../sections';
import { AddSlot } from './AddSlot';
import { SectionFrame } from './SectionFrame';

interface Props {
  doc: PageDoc;
  activeId: string | null;
  onEdit: (sectionId: string) => void;
  onAdd: (index: number) => void;
}

/** The page as visitors see it, with every section tappable and an "add" slot between sections. */
export function Canvas({ doc, activeId, onEdit, onAdd }: Props) {
  const highlight = useHighlight((s) => s.highlight);
  const refs = useRef(new Map<string, HTMLDivElement>());

  // Scroll to the first highlighted section, once per highlight. A section the assistant
  // just added can arrive a render after the highlight, so wait for it to be on the page.
  const scrolledFor = useRef<number | null>(null);
  useEffect(() => {
    if (!highlight || scrolledFor.current === highlight.key) return;
    const id = highlight.ids.find((i) => refs.current.has(i));
    if (!id) return;
    scrolledFor.current = highlight.key;
    refs.current.get(id)!.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlight, doc]);

  // Keep the section being edited at the top of the view: when the editor opens, and
  // each time it's moved up or down. At the top it also stays clear of the phone's edit sheet.
  const activeIndex = doc.sections.findIndex((s) => s.id === activeId);
  useEffect(() => {
    if (activeId) refs.current.get(activeId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeId, activeIndex]);

  return (
    <div className="site" aria-label="Your page">
      {doc.sections.map((section, index) => {
        const typeLabel = getDefinition(section.type).label;
        const isHighlighted = highlight?.ids.includes(section.id) ?? false;
        return (
          <Fragment key={section.id}>
            <AddSlot onClick={() => onAdd(index)} />
            <SectionFrame
              // A new key restarts the highlight animation when the same section is highlighted again.
              key={isHighlighted ? `${section.id}-${highlight!.key}` : section.id}
              ref={(el) => {
                if (el) refs.current.set(section.id, el);
                else refs.current.delete(section.id);
              }}
              label={`${typeLabel}: ${sectionTitle(section)}`}
              typeLabel={typeLabel}
              active={activeId === section.id}
              highlight={isHighlighted ? highlight : null}
              onEdit={() => onEdit(section.id)}
            >
              <SectionView section={section} />
            </SectionFrame>
          </Fragment>
        );
      })}
      <AddSlot onClick={() => onAdd(doc.sections.length)} last />
      {doc.sections.length === 0 && <p className="site__empty">Your page is empty. Add a section to get started.</p>}
    </div>
  );
}
