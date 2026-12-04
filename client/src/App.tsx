import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deepEqual,
  getDefinition,
  randomId,
  sectionTitle,
  type PageDoc,
  type PlainObject,
  type RevisionDTO,
  type Section,
  type SectionType,
} from '@site-studio/shared';
import { Canvas } from './components/Canvas';
import { Toasts } from './components/Toasts';
import { AddSectionSheet } from './editor/AddSectionSheet';
import { EditSheet } from './editor/EditSheet';
import { DESKTOP, useMediaQuery } from './lib/useMediaQuery';
import { ChatPanel } from './panel/ChatPanel';
import { HistoryPanel } from './panel/HistoryPanel';
import { errorText, useApplyOps, useIsSaving, usePage, useUndo } from './queries';
import { useUi } from './ui';

type Editor =
  | { mode: 'edit'; sectionId: string; sectionType: SectionType; draft: PlainObject; original: PlainObject }
  | { mode: 'add'; sectionId: string; sectionType: SectionType; index: number; draft: PlainObject };

type Tab = 'assistant' | 'history';

export function App() {
  const pageQuery = usePage();
  const page = pageQuery.data;
  const { highlight, pushToast } = useUi();
  const applyOps = useApplyOps();
  const undo = useUndo();
  const isDesktop = useMediaQuery(DESKTOP);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [addIndex, setAddIndex] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('assistant');
  const [panelOpen, setPanelOpen] = useState(false); // phone only

  // If the section being edited disappears (assistant removed it, undo, …), close the editor.
  useEffect(() => {
    if (editor?.mode === 'edit' && page && !page.doc.sections.some((s) => s.id === editor.sectionId)) {
      setEditor(null);
    }
  }, [page, editor]);

  /** What the canvas shows: the saved page plus any unsaved draft, so edits preview live. */
  const previewDoc = useMemo<PageDoc | null>(() => {
    if (!page) return null;
    if (!editor) return page.doc;
    if (editor.mode === 'edit') {
      return {
        ...page.doc,
        sections: page.doc.sections.map((s) => (s.id === editor.sectionId ? ({ ...s, props: editor.draft } as Section) : s)),
      };
    }
    const sections = [...page.doc.sections];
    sections.splice(editor.index, 0, { id: editor.sectionId, type: editor.sectionType, props: editor.draft } as Section);
    return { ...page.doc, sections };
  }, [page, editor]);

  const closeEditor = useCallback(() => setEditor(null), []);
  const closePicker = useCallback(() => setAddIndex(null), []);

  if (!page && pageQuery.isError) {
    return (
      <div className="splash">
        <p>{errorText(pageQuery.error)}</p>
        <button type="button" className="btn btn--primary" onClick={() => void pageQuery.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  if (!page || !previewDoc) return <div className="splash">Loading your page…</div>;

  const openEdit = (sectionId: string) => {
    const section = page.doc.sections.find((s) => s.id === sectionId);
    if (!section) return;
    const props = structuredClone(section.props) as PlainObject;
    setAddIndex(null);
    setPanelOpen(false);
    setEditor({ mode: 'edit', sectionId, sectionType: section.type, draft: props, original: props });
  };

  const startAdd = (type: SectionType) => {
    const index = addIndex ?? page.doc.sections.length;
    setAddIndex(null);
    setEditor({
      mode: 'add',
      sectionId: randomId(type),
      sectionType: type,
      index,
      draft: structuredClone(getDefinition(type).defaults) as PlainObject,
    });
  };

  const save = () => {
    if (!editor) return;
    if (editor.mode === 'edit') {
      if (!deepEqual(editor.draft, editor.original)) {
        applyOps.mutate([{ op: 'update_section', sectionId: editor.sectionId, props: editor.draft }]);
      }
    } else {
      applyOps.mutate([
        { op: 'add_section', sectionType: editor.sectionType, sectionId: editor.sectionId, props: editor.draft, index: editor.index },
      ]);
    }
    setEditor(null);
  };

  const editingIndex = editor?.mode === 'edit' ? page.doc.sections.findIndex((s) => s.id === editor.sectionId) : -1;
  const editingSection = editingIndex >= 0 ? page.doc.sections[editingIndex] : undefined;

  const move = (direction: -1 | 1) => {
    if (!editingSection) return;
    applyOps.mutate([{ op: 'move_section', sectionId: editingSection.id, toIndex: editingIndex + direction }]);
  };

  const remove = async () => {
    if (!editingSection) return;
    const name = sectionTitle(editingSection);
    setEditor(null);
    const res = await applyOps.mutateAsync([{ op: 'remove_section', sectionId: editingSection.id }]).catch(() => null);
    const revision = res?.revision;
    if (revision) {
      pushToast({ tone: 'info', text: `Deleted “${name}”.`, action: { label: 'Undo', run: () => undo.mutate(revision.id) } });
    }
  };

  const onAssistantChanged = (revision: RevisionDTO) => {
    if (isDesktop) return; // the change card in the chat is right next to the page
    setPanelOpen(false); // on a phone, get out of the way so she sees the change happen
    pushToast({
      tone: 'info',
      text: `Assistant: ${revision.summary}`,
      action: { label: 'Undo', run: () => undo.mutate(revision.id) },
    });
  };

  const openPanel = (next: Tab) => {
    setTab(next);
    setEditor(null);
    setPanelOpen(true);
  };

  const editorTitle =
    editor?.mode === 'edit' && editingSection
      ? sectionTitle({ ...editingSection, props: editor.draft } as Section)
      : editor
        ? getDefinition(editor.sectionType).label
        : '';

  return (
    <div className={`studio ${editor ? 'has-editor' : ''} ${panelOpen ? 'has-panel' : ''}`}>
      <header className="topbar">
        <div className="topbar__brand">
          <span className="topbar__logo" aria-hidden>
            ◐
          </span>
          <div>
            <div className="topbar__name">{page.name}</div>
            <div className="topbar__product">Site Studio</div>
          </div>
        </div>
        <SaveIndicator />
        <button type="button" className="btn btn--small topbar__history" onClick={() => openPanel('history')}>
          History
        </button>
      </header>

      <main className="workspace">
        <div className="canvas">
          <Canvas
            doc={previewDoc}
            activeId={editor?.sectionId ?? null}
            highlight={highlight}
            onEdit={openEdit}
            onAdd={(index) => {
              setEditor(null);
              setAddIndex(index);
            }}
          />
        </div>

        <aside className={`panel ${panelOpen ? 'is-open' : ''}`} aria-label="Assistant and history">
          <div className="panel__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'assistant'} onClick={() => setTab('assistant')}>
              ✦ Assistant
            </button>
            <button type="button" role="tab" aria-selected={tab === 'history'} onClick={() => setTab('history')}>
              History
            </button>
            <button type="button" className="icon-btn panel__close" aria-label="Close" onClick={() => setPanelOpen(false)}>
              ✕
            </button>
          </div>
          <div className="panel__body">{tab === 'assistant' ? <ChatPanel onChanged={onAssistantChanged} /> : <HistoryPanel />}</div>
        </aside>
      </main>

      {!editor && !panelOpen && addIndex === null && (
        <button type="button" className="ask-fab" onClick={() => openPanel('assistant')}>
          ✦ Ask for a change
        </button>
      )}

      {editor && (
        <EditSheet
          key={editor.sectionId}
          mode={editor.mode}
          sectionType={editor.sectionType}
          title={editorTitle}
          draft={editor.draft}
          dirty={editor.mode === 'add' || !deepEqual(editor.draft, editor.original)}
          onChange={(draft) => setEditor((e) => (e ? { ...e, draft } : e))}
          onSave={save}
          onCancel={closeEditor}
          onMove={move}
          canMoveUp={editingIndex > 0}
          canMoveDown={editingIndex >= 0 && editingIndex < page.doc.sections.length - 1}
          onDelete={() => void remove()}
        />
      )}

      {addIndex !== null && <AddSectionSheet doc={page.doc} onPick={startAdd} onClose={closePicker} />}

      <Toasts />
    </div>
  );
}

function SaveIndicator() {
  const saving = useIsSaving();
  return (
    <div className={`save ${saving ? 'save--saving' : ''}`} role="status">
      <span className="save__dot" aria-hidden />
      {saving ? 'Saving…' : 'All changes saved'}
    </div>
  );
}
