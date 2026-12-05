/**
 * The editor screen. This is where features are put together: features don't
 * import each other, so anything that connects two of them happens here.
 */
import { useState } from 'react';
import type { Op, RevisionDTO } from '@site-studio/shared';
import { Button, Toaster } from '../components/ui';
import { ChatPanel } from '../features/assistant';
import { AddSectionSheet, EditSheet, useEditor } from '../features/editor';
import { ChangeCard, HistoryPanel, useUndo } from '../features/history';
import { Canvas, useApplyOps, usePage } from '../features/page';
import { DESKTOP, useMediaQuery } from '../hooks/use-media-query';
import { errorMessage } from '../lib/api-client';
import { toast } from '../stores/toasts';
import { cn } from '../utils/cn';
import { SidePanel, type PanelTab } from './layout/SidePanel';
import { TopBar } from './layout/TopBar';

export function App() {
  const pageQuery = usePage();
  const page = pageQuery.data;
  const applyOps = useApplyOps();
  const undo = useUndo();
  const isDesktop = useMediaQuery(DESKTOP);
  const [tab, setTab] = useState<PanelTab>('assistant');
  const [panelOpen, setPanelOpen] = useState(false); // phones only

  const offerUndo = (text: string, revision: RevisionDTO) =>
    toast.info(text, { label: 'Undo', run: () => undo.mutate(revision.id) });

  const editor = useEditor({
    doc: page?.doc,
    commit: (ops: Op[]) => applyOps.mutateAsync(ops).catch(() => null), // errors are already shown as a toast
    onRemoved: (name, revision) => offerUndo(`Deleted “${name}”.`, revision),
  });

  if (!page && pageQuery.isError) {
    return (
      <div className="splash">
        <p>{errorMessage(pageQuery.error)}</p>
        <Button variant="primary" onClick={() => void pageQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!page || !editor.previewDoc) return <div className="splash">Loading your page…</div>;

  const openPanel = (next: PanelTab) => {
    setTab(next);
    editor.close();
    setPanelOpen(true);
  };

  const onAssistantChanged = (revision: RevisionDTO) => {
    if (isDesktop) return; // the change card in the chat is right next to the page
    setPanelOpen(false); // on a phone, get out of the way so she sees the change happen
    offerUndo(`Assistant: ${revision.summary}`, revision);
  };

  const { draft } = editor;

  return (
    <div className={cn('studio', draft && 'has-editor', panelOpen && 'has-panel')}>
      <TopBar businessName={page.name} onOpenHistory={() => openPanel('history')} />

      <main className="workspace">
        <div className="canvas">
          <Canvas
            doc={editor.previewDoc}
            activeId={draft?.sectionId ?? null}
            onEdit={(id) => {
              setPanelOpen(false);
              editor.open(id);
            }}
            onAdd={editor.openPicker}
          />
        </div>

        <SidePanel tab={tab} onTabChange={setTab} open={panelOpen} onClose={() => setPanelOpen(false)}>
          {tab === 'assistant' ? (
            <ChatPanel renderChange={(revision) => <ChangeCard revision={revision} />} onChanged={onAssistantChanged} />
          ) : (
            <HistoryPanel />
          )}
        </SidePanel>
      </main>

      {!draft && !panelOpen && editor.pickerIndex === null && (
        <button type="button" className="ask-fab" onClick={() => openPanel('assistant')}>
          ✦ Ask for a change
        </button>
      )}

      {draft && (
        <EditSheet
          key={draft.sectionId}
          mode={draft.mode}
          sectionType={draft.sectionType}
          title={editor.title}
          draft={draft.draft}
          dirty={editor.dirty}
          onChange={editor.change}
          onSave={editor.save}
          onCancel={editor.close}
          onMove={editor.move}
          canMoveUp={editor.canMoveUp}
          canMoveDown={editor.canMoveDown}
          onDelete={() => void editor.remove()}
        />
      )}

      {editor.pickerIndex !== null && <AddSectionSheet doc={page.doc} onPick={editor.startAdding} onClose={editor.closePicker} />}

      <Toaster />
    </div>
  );
}
