import { useEffect } from 'react';
import { MAX_SECTIONS, SECTION_TYPES, countOfType, getDefinition, type PageDoc, type SectionType } from '@site-studio/shared';

interface Props {
  doc: PageDoc;
  onPick: (type: SectionType) => void;
  onClose: () => void;
}

export function AddSectionSheet({ doc, onPick, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pageFull = doc.sections.length >= MAX_SECTIONS;

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <section className="sheet sheet--picker" role="dialog" aria-label="Add a section">
        <header className="sheet__header">
          <div>
            <div className="sheet__eyebrow">Add a section</div>
            <h2 className="sheet__title">What would you like to add?</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="sheet__body picker">
          {pageFull && <p className="notice">Your page has the most sections it can hold ({MAX_SECTIONS}).</p>}
          {SECTION_TYPES.map((type) => {
            const def = getDefinition(type);
            const atLimit = def.maxPerPage !== undefined && countOfType(doc, type) >= def.maxPerPage;
            return (
              <button key={type} type="button" className="picker__option" disabled={atLimit || pageFull} onClick={() => onPick(type)}>
                <span className="picker__label">{def.label}</span>
                <span className="picker__desc">{atLimit ? `Your page already has one. Edit that one instead.` : def.description}</span>
              </button>
            );
          })}
          <p className="picker__footnote">Need something that isn’t here? Ask the assistant. It’ll pass the request to the team.</p>
        </div>
      </section>
    </>
  );
}
