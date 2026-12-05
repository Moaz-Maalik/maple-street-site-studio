/**
 * Everything about editing by hand: which section is open, its unsaved draft,
 * the live preview, and turning save / move / delete into page operations.
 *
 * It doesn't save anything itself: the caller passes `commit`, so this feature
 * doesn't depend on how the page is stored.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deepEqual,
  getDefinition,
  randomId,
  sectionTitle,
  type CommitResponse,
  type Op,
  type PageDoc,
  type PlainObject,
  type RevisionDTO,
  type Section,
  type SectionType,
} from '@site-studio/shared';

type Draft =
  | { mode: 'edit'; sectionId: string; sectionType: SectionType; draft: PlainObject; original: PlainObject }
  | { mode: 'add'; sectionId: string; sectionType: SectionType; index: number; draft: PlainObject };

interface Options {
  doc: PageDoc | undefined;
  /** Save these ops. Resolves to the server's answer, or null if it failed. */
  commit: (ops: Op[]) => Promise<CommitResponse | null>;
  /** Called after a section was deleted, e.g. to offer Undo. */
  onRemoved?: (sectionName: string, revision: RevisionDTO) => void;
}

export function useEditor({ doc, commit, onRemoved }: Options) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pickerIndex, setPickerIndex] = useState<number | null>(null);

  // If the section being edited disappears (the assistant removed it, an undo, …), close the editor.
  useEffect(() => {
    if (draft?.mode === 'edit' && doc && !doc.sections.some((s) => s.id === draft.sectionId)) setDraft(null);
  }, [doc, draft]);

  /** What the page shows: the saved page with the unsaved draft swapped in, so edits preview live. */
  const previewDoc = useMemo<PageDoc | undefined>(() => {
    if (!doc || !draft) return doc;
    if (draft.mode === 'edit') {
      return { ...doc, sections: doc.sections.map((s) => (s.id === draft.sectionId ? ({ ...s, props: draft.draft } as Section) : s)) };
    }
    const sections = [...doc.sections];
    sections.splice(draft.index, 0, { id: draft.sectionId, type: draft.sectionType, props: draft.draft } as Section);
    return { ...doc, sections };
  }, [doc, draft]);

  const index = draft?.mode === 'edit' && doc ? doc.sections.findIndex((s) => s.id === draft.sectionId) : -1;
  const section = index >= 0 ? doc?.sections[index] : undefined;

  const close = useCallback(() => setDraft(null), []);
  const closePicker = useCallback(() => setPickerIndex(null), []);

  const open = (sectionId: string) => {
    const found = doc?.sections.find((s) => s.id === sectionId);
    if (!found) return;
    const props = structuredClone(found.props) as PlainObject;
    setPickerIndex(null);
    setDraft({ mode: 'edit', sectionId, sectionType: found.type, draft: props, original: props });
  };

  const openPicker = (at: number) => {
    setDraft(null);
    setPickerIndex(at);
  };

  const startAdding = (type: SectionType) => {
    const at = pickerIndex ?? doc?.sections.length ?? 0;
    setPickerIndex(null);
    setDraft({ mode: 'add', sectionId: randomId(type), sectionType: type, index: at, draft: structuredClone(getDefinition(type).defaults) as PlainObject });
  };

  const change = (next: PlainObject) => setDraft((d) => (d ? { ...d, draft: next } : d));

  const dirty = draft ? draft.mode === 'add' || !deepEqual(draft.draft, draft.original) : false;

  const save = () => {
    if (!draft) return;
    if (draft.mode === 'add') {
      void commit([{ op: 'add_section', sectionType: draft.sectionType, sectionId: draft.sectionId, props: draft.draft, index: draft.index }]);
    } else if (dirty) {
      void commit([{ op: 'update_section', sectionId: draft.sectionId, props: draft.draft }]);
    }
    setDraft(null);
  };

  const move = (direction: -1 | 1) => {
    if (section) void commit([{ op: 'move_section', sectionId: section.id, toIndex: index + direction }]);
  };

  const remove = async () => {
    if (!section) return;
    const name = sectionTitle(section);
    setDraft(null);
    const res = await commit([{ op: 'remove_section', sectionId: section.id }]);
    if (res?.revision) onRemoved?.(name, res.revision);
  };

  const title =
    draft?.mode === 'edit' && section
      ? sectionTitle({ ...section, props: draft.draft } as Section)
      : draft
        ? getDefinition(draft.sectionType).label
        : '';

  return {
    draft,
    pickerIndex,
    previewDoc,
    title,
    dirty,
    canMoveUp: index > 0,
    canMoveDown: index >= 0 && !!doc && index < doc.sections.length - 1,
    open,
    close,
    openPicker,
    closePicker,
    startAdding,
    change,
    save,
    move,
    remove,
  };
}
