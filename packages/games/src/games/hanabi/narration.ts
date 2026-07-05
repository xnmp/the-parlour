import { describeCard } from './cards.js';
import type { Card, Clue } from './types.js';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

function ordinal(index: number): string {
  return ORDINALS[index] ?? `${index + 1}th`;
}

/** "1st" | "1st and 3rd" | "1st, 3rd and 4th" */
function joinOrdinals(indices: readonly number[]): string {
  const words = indices.map(ordinal);
  if (words.length === 1) return words[0]!;
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** e.g. "Ada told Bo: your 2nd and 4th cards are blue" */
export function clueNarration(
  fromName: string,
  toName: string,
  touched: readonly number[],
  clue: Clue,
): string {
  const ordinals = joinOrdinals(touched);
  const noun = touched.length > 1 ? 'cards' : 'card';
  const verb = touched.length > 1 ? 'are' : 'is';
  const descriptor = clue.kind === 'color' ? clue.color : `rank ${clue.rank}`;
  return `${fromName} told ${toName}: your ${ordinals} ${noun} ${verb} ${descriptor}`;
}

export function playNarration(name: string, card: Card, ok: boolean): string {
  return ok
    ? `${name} plays ${describeCard(card)} — it fits!`
    : `${name} plays ${describeCard(card)} — misplay, a fuse burns.`;
}

export function discardNarration(name: string, card: Card): string {
  return `${name} discards ${describeCard(card)}.`;
}

export function fireworksNarration(color: Card['color']): string {
  return `The ${color} fireworks are complete!`;
}

/** Official parlour-voice bands for the final score. */
export function scoreBandSummary(score: number): string {
  if (score === 25) return 'Legendary — nobody will forget this show. Score 25.';
  if (score >= 21) return `The audience is enthusiastic! Score ${score}.`;
  if (score >= 16) return `The audience is pleased. Score ${score}.`;
  if (score >= 11) return `The regulars have seen better. Score ${score}.`;
  if (score >= 6) return `Polite applause at best. Score ${score}.`;
  return `The crowd boos. Score ${score}.`;
}

export const FUSE_OUT_SUMMARY = 'The fuse burns out — the show is a disaster. Score 0.';

const LOG_CAP = 30;

/** Appends a line, keeping only the most recent `LOG_CAP` entries. */
export function appendLog(log: readonly string[], line: string): string[] {
  const next = [...log, line];
  return next.length > LOG_CAP ? next.slice(next.length - LOG_CAP) : next;
}
