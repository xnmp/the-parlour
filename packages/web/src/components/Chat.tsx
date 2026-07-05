import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@parlour/shared';
import { Coaster } from './Coaster';
import './Chat.css';

interface ChatProps {
  chat: ChatMessage[];
  onSend: (text: string) => void;
  placeholder?: string;
}

export function Chat({ chat, onSend, placeholder = 'Say something…' }: ChatProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the transcript pinned to the newest line.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  const submit = (): void => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="chat">
      <div className="chat__log" ref={scrollRef}>
        {chat.length === 0 && <p className="chat__empty">No word yet.</p>}
        {chat.map((m, i) => {
          const system = m.kind === 'system' || m.from === '⁂';
          return (
            <div
              key={`${m.ts}-${i}`}
              className={`chat__line ${system ? 'chat__line--system' : ''} ${
                m.kind === 'success' ? 'chat__line--success' : ''
              }`}
            >
              {system ? (
                <span className="chat__sys-mark" aria-hidden="true">
                  ⁂
                </span>
              ) : (
                <Coaster name={m.from} size={22} className="chat__coaster" />
              )}
              <span className="chat__text">
                {!system && <span className="chat__from">{m.from}</span>}
                {m.text}
              </span>
            </div>
          );
        })}
      </div>
      <form
        className="chat__compose"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          className="chat__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          aria-label="Chat message"
          maxLength={280}
        />
        <button type="submit" className="chat__send" disabled={!draft.trim()} aria-label="Send">
          →
        </button>
      </form>
    </div>
  );
}
