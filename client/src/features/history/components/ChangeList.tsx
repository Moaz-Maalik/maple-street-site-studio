import type { ChangeItem } from '@site-studio/shared';
import { InlineText } from '../../../components/RichText';
import { Pill } from '../../../components/ui';

const KIND_LABEL: Record<ChangeItem['kind'], string> = {
  added: 'Added',
  removed: 'Removed',
  updated: 'Edited',
  moved: 'Moved',
};

/** The exact list of what a change did, e.g. "Opening hours · Monday: 7am–6pm → Closed". */
export function ChangeList({ changes, onShow }: { changes: ChangeItem[]; onShow?: (sectionId: string) => void }) {
  if (!changes.length) return null;
  return (
    <ul className="changes">
      {changes.map((c) => (
        <li key={`${c.kind}-${c.sectionId}`} className={`changes__item changes__item--${c.kind}`}>
          <div className="changes__head">
            <Pill tone={c.kind}>{KIND_LABEL[c.kind]}</Pill>
            {onShow && c.kind !== 'removed' ? (
              <button type="button" className="link" onClick={() => onShow(c.sectionId)}>
                {c.title}
              </button>
            ) : (
              <span>{c.title}</span>
            )}
          </div>
          {c.details.length > 0 && (
            <ul className="changes__details">
              {c.details.map((d, i) => (
                <li key={i}>
                  <span className="changes__label">{d.label}</span>{' '}
                  {d.before !== undefined && (
                    <>
                      <del>
                        <InlineText text={d.before} />
                      </del>{' '}
                      →{' '}
                    </>
                  )}
                  {d.after !== undefined && (
                    <ins>
                      <InlineText text={d.after} />
                    </ins>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
