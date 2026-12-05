import { MAX_SECTIONS, SECTION_TYPES, countOfType, getDefinition, type PageDoc, type SectionType } from '@site-studio/shared';
import { Notice, Sheet, SheetBody } from '../../../components/ui';

interface Props {
  doc: PageDoc;
  onPick: (type: SectionType) => void;
  onClose: () => void;
}

/** "What would you like to add?" Built from the section catalog; types at their limit are disabled. */
export function AddSectionSheet({ doc, onPick, onClose }: Props) {
  const pageFull = doc.sections.length >= MAX_SECTIONS;
  return (
    <Sheet variant="dialog" label="Add a section" eyebrow="Add a section" title="What would you like to add?" onClose={onClose}>
      <SheetBody className="picker">
        {pageFull && <Notice>Your page has the most sections it can hold ({MAX_SECTIONS}).</Notice>}
        {SECTION_TYPES.map((type) => {
          const def = getDefinition(type);
          const atLimit = def.maxPerPage !== undefined && countOfType(doc, type) >= def.maxPerPage;
          return (
            <button key={type} type="button" className="picker__option" disabled={atLimit || pageFull} onClick={() => onPick(type)}>
              <span className="picker__label">{def.label}</span>
              <span className="picker__desc">{atLimit ? 'Your page already has one. Edit that one instead.' : def.description}</span>
            </button>
          );
        })}
        <p className="picker__footnote">Need something that isn’t here? Ask the assistant. It’ll pass the request to the team.</p>
      </SheetBody>
    </Sheet>
  );
}
