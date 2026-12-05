import { useMemo } from 'react';
import { getDefinition, issuesByPath, type PlainObject, type SectionType } from '@site-studio/shared';
import { Button, Sheet, SheetFooter } from '../../../components/ui';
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
  onMove: (direction: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDelete: () => void;
}

/** The form for one section. Its fields come from the section catalog, so new types need no form code. */
export function EditSheet(props: Props) {
  const { mode, sectionType, title, draft, dirty, onChange, onSave, onCancel } = props;
  const def = getDefinition(sectionType);
  // Same schema the server checks with, so errors show while she types.
  const validation = useMemo(() => def.schema.safeParse(draft), [def, draft]);
  const errors = validation.success ? {} : issuesByPath(validation.error);
  const canSave = validation.success && (dirty || mode === 'add');

  const toolbar =
    mode === 'edit' ? (
      <>
        <Button size="sm" disabled={!props.canMoveUp} onClick={() => props.onMove(-1)}>
          ↑ Move up
        </Button>
        <Button size="sm" disabled={!props.canMoveDown} onClick={() => props.onMove(1)}>
          ↓ Move down
        </Button>
        <Button size="sm" danger onClick={props.onDelete}>
          Delete section
        </Button>
      </>
    ) : undefined;

  const hint = !validation.success
    ? 'Fix the highlighted fields to save.'
    : dirty
      ? 'Previewing on the page. Not saved yet.'
      : undefined;

  return (
    <Sheet
      variant="side"
      label={`Edit ${title}`}
      eyebrow={mode === 'add' ? 'New section' : def.label}
      title={title}
      closeLabel="Close without saving"
      onClose={onCancel}
      toolbar={toolbar}
    >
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
      <SheetFooter hint={hint}>
        <Button variant="ghost" onClick={onCancel}>
          {dirty ? 'Discard' : 'Close'}
        </Button>
        <Button variant="primary" disabled={!canSave} onClick={onSave}>
          {mode === 'add' ? 'Add to page' : 'Save'}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
