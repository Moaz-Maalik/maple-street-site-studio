import { useEffect, useRef, useState } from 'react';
import type { ChatMessageDTO, RevisionDTO } from '@site-studio/shared';
import { RichText } from '../site/views';
import { useMessages, useSendMessage, useUndo } from '../queries';
import { useUi } from '../ui';
import { ChangeList } from './ChangeList';

const SUGGESTIONS = [
  'We are closed Mondays now',
  'Make the about text warmer and shorter',
  'Add a section for holiday pie pre-orders',
];

interface Props {
  /** Called after the assistant changed the page (the phone layout uses it to reveal the page). */
  onChanged?: (revision: RevisionDTO) => void;
}

export function ChatPanel({ onChanged }: Props) {
  const messages = useMessages().data ?? [];
  const sendMessage = useSendMessage();
  const assistantBusy = sendMessage.isPending;
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, assistantBusy]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || assistantBusy) return;
    setDraft('');
    try {
      const result = await sendMessage.mutateAsync(message);
      if (result.revision) onChanged?.(result.revision);
    } catch {
      setDraft(message); // failed (the error is shown as a toast): give her the text back to retry
    }
  };

  return (
    <div className="chat">
      <div className="chat__messages" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="chat__empty">
            <p>
              <strong>Tell me what to change</strong> and I’ll update your page. You’ll see exactly what changed, and you
              can undo it with one tap.
            </p>
          </div>
        )}
        {messages.map((m) => (
          <Message key={m.id} message={m} />
        ))}
        {assistantBusy && (
          <div className="bubble bubble--assistant bubble--typing">
            <span className="dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            Working on it…
          </div>
        )}
      </div>

      <div className="chat__composer">
        {messages.length === 0 && (
          <div className="chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="chip" disabled={assistantBusy} onClick={() => void send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <textarea
            value={draft}
            rows={2}
            maxLength={1000}
            placeholder="e.g. “Add a pumpkin pie to the menu for $30”"
            aria-label="Message the assistant"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          <button type="submit" className="btn btn--primary" disabled={!draft.trim() || assistantBusy}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

function Message({ message }: { message: ChatMessageDTO }) {
  return (
    <div className={`bubble bubble--${message.role}`}>
      <RichText text={message.text} />
      {message.change && <ChangeCard revision={message.change} />}
    </div>
  );
}

function ChangeCard({ revision }: { revision: RevisionDTO }) {
  const { showOnPage } = useUi();
  const undo = useUndo();
  const busy = undo.isPending;
  const undone = revision.revertedByRevisionId !== null;
  const run = (id: number) => undo.mutate(id);

  return (
    <div className={`change-card ${undone ? 'is-undone' : ''}`}>
      <ChangeList changes={revision.changes} onShow={(id) => showOnPage([id], 'assistant')} />
      <div className="change-card__actions">
        {undone ? (
          <>
            <span className="change-card__status">Undone</span>
            <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(revision.revertedByRevisionId!)}>
              Redo
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(revision.id)}>
            ↶ Undo
          </button>
        )}
      </div>
    </div>
  );
}
