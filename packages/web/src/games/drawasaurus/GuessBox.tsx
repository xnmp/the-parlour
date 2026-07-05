import { useEffect, useRef, useState } from 'react';
import type { Phase } from '@parlour/games/drawasaurus/engine.js';
import type { ChatMessage } from '@parlour/shared';
import { Coaster } from '../../components/Coaster';
import { playSound } from '../../lib/sound';
import { isGuessedLine, isYourGuessLine } from './chatLines';
import { fireGuessConfetti } from './confettiBurst';
import { DRAWER_CHAT_PLACEHOLDER, GUESSED_PLACEHOLDER, GUESS_PLACEHOLDER, PLAIN_CHAT_PLACEHOLDER } from './copy';

interface GuessBoxProps {
  chat: readonly ChatMessage[];
  sendChat: (text: string) => void;
  onEvent: (cb: (e: { type: string; [k: string]: unknown }) => void) => () => void;
  you: string | null;
  phase: Phase;
  isDrawer: boolean;
  youGuessedIt: boolean;
}

/**
 * Drawasaurus owns the whole guess/chat experience (the shell's chat panel
 * is hidden — see the registry's `hideShellChat`). Correct guesses land here
 * as system lines the engine already narrates; this component only styles
 * them and fires the guessed-it confetti + sound.
 */
export function GuessBox({ chat, sendChat, onEvent, you, phase, isDrawer, youGuessedIt }: GuessBoxProps) {
  const [draft, setDraft] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  useEffect(
    () =>
      onEvent((e) => {
        if (e.type !== 'guessed') return;
        const youGuessed = you !== null && e.player === you;
        playSound(youGuessed ? 'fanfare' : 'chime');
        if (feedRef.current) fireGuessConfetti(feedRef.current);
      }),
    [onEvent, you],
  );

  const placeholder = isDrawer
    ? DRAWER_CHAT_PLACEHOLDER
    : phase !== 'drawing'
      ? PLAIN_CHAT_PLACEHOLDER
      : youGuessedIt
        ? GUESSED_PLACEHOLDER
        : GUESS_PLACEHOLDER;

  const submit = (): void => {
    const text = draft.trim();
    if (!text) return;
    sendChat(text);
    setDraft('');
  };

  return (
    <div className="dz-guess">
      <div className="dz-guess__feed" ref={feedRef}>
        {chat.length === 0 && <p className="dz-guess__empty">Nobody's said a word yet.</p>}
        {chat.map((m, i) => {
          const system = m.kind === 'system' || m.from === '⁂';
          const guessed = isGuessedLine(m);
          const yours = isYourGuessLine(m);
          const cls = [
            'dz-guess__line',
            system && 'dz-guess__line--system',
            guessed && 'dz-guess__line--guessed',
            yours && 'dz-guess__line--yours',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={`${m.ts}-${i}`} className={cls}>
              {system ? (
                <span className="dz-guess__sys-mark" aria-hidden="true">
                  ⁂
                </span>
              ) : (
                <Coaster name={m.from} size={20} className="dz-guess__coaster" />
              )}
              <span className="dz-guess__text">
                {!system && <span className="dz-guess__from">{m.from}</span>}
                {m.text}
              </span>
            </div>
          );
        })}
      </div>
      <form
        className="dz-guess__compose"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="dz-guess-input">
          Guess or chat
        </label>
        <input
          id="dz-guess-input"
          data-testid="draw-guess-input"
          className="dz-guess__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          maxLength={300}
          autoComplete="off"
        />
        <button
          type="submit"
          className="dz-guess__send"
          data-testid="draw-guess-send"
          disabled={!draft.trim()}
          aria-label="Send"
        >
          →
        </button>
      </form>
    </div>
  );
}
