import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatMessageDTO, RevisionDTO } from '@site-studio/shared';
import { RichText } from '../../../components/RichText';
import { Button } from '../../../components/ui';
import { cn } from '../../../utils/cn';
import { useMessages, useSendMessage } from '../api/chat';

const SUGGESTIONS = [
  'We are closed Mondays now',
  'Make the about text warmer and shorter',
  'Add a section for holiday pie pre-orders',
];

interface Props {
  /** Shows what a change did (with Undo). Passed in by the app, so this feature doesn't depend on history. */
  renderChange: (revision: RevisionDTO) => ReactNode;
  /** Called after the assistant changed the page (the phone layout uses it to reveal the page). */
  onChanged?: (revision: RevisionDTO) => void;
}

export function ChatPanel({ renderChange, onChanged }: Props) {
  const chat = useMessages();
  const messages = chat.data ?? [];
  const sendMessage = useSendMessage();
  const assistantBusy = sendMessage.isPending;
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  // Scroll to the newest message when one arrives (not when earlier ones are loaded above).
  const newestId = messages.at(-1)?.id;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [newestId, assistantBusy]);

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
        {chat.hasNextPage && (
          <Button size="sm" variant="ghost" className="chat__earlier" disabled={chat.isFetchingNextPage} onClick={() => void chat.fetchNextPage()}>
            {chat.isFetchingNextPage ? 'Loading…' : 'Load earlier messages'}
          </Button>
        )}
        {messages.length === 0 && (
          <div className="chat__empty">
            <p>
              <strong>Tell me what to change</strong> and I’ll update your page. You’ll see exactly what changed, and you
              can undo it with one tap.
            </p>
          </div>
        )}
        {messages.map((m) => (
          <Message key={m.id} message={m} renderChange={renderChange} />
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
          <Button type="submit" variant="primary" disabled={!draft.trim() || assistantBusy}>
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}

function Message({ message, renderChange }: { message: ChatMessageDTO; renderChange: Props['renderChange'] }) {
  return (
    <div className={cn('bubble', `bubble--${message.role}`)}>
      <RichText text={message.text} />
      {message.change && renderChange(message.change)}
    </div>
  );
}
