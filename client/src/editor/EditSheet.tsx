import { useEffect, useMemo } from 'react';
import { getDefinition, issuesByPath, type PlainObject, type SectionType } from '@site-studio/shared';
import { Fields } from './Fields';

interface Props {
  mode: 'edit' | 'add';
  sectionType: SectionType;
  title: string;
  draft: PlainObject;
  dirty: boolean;
  onChange: (draft: PlainObject) => void;
  onSave: () => void;
  onCancel: () => void;
  onMove?: (direction: -1 | 1) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onDelete?: () => void;
}

export function EditSheet(props: Props) {
  const { mode, sectionType, title, draft, dirty, onChange, onSave, onCancel } = props;
  const def = getDefinition(sectionType);
  const validation = useMemo(() => def.schema.safeParse(draft), [def, draft]);
  const errors = validation.success ? {} : issuesByPath(validation.error);
  const canSave = validation.success && (dirty || mode === 'add');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <section className="sheet sheet--editor" role="dialog" aria-label={`Edit ${title}`}>
      <header className="sheet__header">
        <div>
          <div className="sheet__eyebrow">{mode === 'add' ? 'New section' : def.label}</div>
          <h2 className="sheet__title">{title}</h2>
        </div>
        <button type="button" className="icon-btn" aria-label="Close without saving" onClick={onCancel}>
          ✕
        </button>
      </header>

      {mode === 'edit' && (
        <div className="sheet__toolbar">
          <button type="button" className="btn btn--small" disabled={!props.canMoveUp} onClick={() => props.onMove?.(-1)}>
            ↑ Move up
          </button>
          <button type="button" className="btn btn--small" disabled={!props.canMoveDown} onClick={() => props.onMove?.(1)}>
            ↓ Move down
          </button>
          <button type="button" className="btn btn--small btn--danger" onClick={props.onDelete}>
            Delete section
          </button>
        </div>
      )}

      <form
        className="sheet__body"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSave();
        }}
      >
        <Fields fields={def.fields} value={draft} onChange={onChange} errors={errors} />
        <button type="submit" hidden />
      </form>

      <footer className="sheet__footer">
        {!validation.success && <span className="sheet__hint">Fix the highlighted fields to save.</span>}
        {validation.success && dirty && <span className="sheet__hint">Previewing on the page. Not saved yet.</span>}
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          {dirty ? 'Discard' : 'Close'}
        </button>
        <button type="button" className="btn btn--primary" disabled={!canSave} onClick={onSave}>
          {mode === 'add' ? 'Add to page' : 'Save'}
        </button>
      </footer>
    </section>
  );
}
