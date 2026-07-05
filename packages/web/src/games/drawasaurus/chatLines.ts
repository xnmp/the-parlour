import type { ChatMessage } from '@parlour/shared';

/**
 * Classifies chat lines for styling. The engine (packages/games/src/games/
 * drawasaurus/chat.ts) only ever tags these as `kind: 'system'` today, so we
 * match its exact copy as a fallback; `kind: 'success'` is honored too in
 * case that ever changes, per the shared `ChatMessage` contract.
 */
const GUESSED_MARK = 'guessed the word!';
const YOU_GOT_IT_PREFIX = 'You got it:';

/** A public "{name} guessed the word! (+N)" narration line. */
export function isGuessedLine(m: ChatMessage): boolean {
  return m.kind === 'success' || (m.kind === 'system' && m.text.includes(GUESSED_MARK));
}

/** The guesser's own private "You got it: WORD (+N)" line — never seen by anyone else. */
export function isYourGuessLine(m: ChatMessage): boolean {
  return m.text.startsWith(YOU_GOT_IT_PREFIX);
}
