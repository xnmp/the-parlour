import type { Standing } from '@parlour/games/tetris/engine.js';

interface Props {
  readonly standings: readonly Standing[];
  readonly you: string | null;
}

const ORDINAL: readonly string[] = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function ordinal(place: number): string {
  return ORDINAL[place] ?? `${place}th`;
}

/** Final-placement banner shown once the match ends. */
export function ResultBanner({ standings, you }: Props) {
  const total = standings.length;
  const champ = standings.find((s) => s.place === 1);
  const me = you ? standings.find((s) => s.id === you) : undefined;
  const won = me?.place === 1;

  let eyebrow: string;
  let headline: string;
  let sub: string;
  if (won) {
    eyebrow = 'Last stack standing';
    headline = 'You take the table.';
    sub = `${total - 1} ${total - 1 === 1 ? 'rival' : 'rivals'} buried. The house is yours.`;
  } else if (me) {
    eyebrow = 'You are out';
    headline = `${ordinal(me.place)} of ${total}.`;
    sub = 'The stack caught up with you — settle in and watch it end.';
  } else {
    eyebrow = 'The table has emptied';
    headline = champ ? `${champ.name} takes it.` : 'A draw at the last.';
    sub = 'Last stack standing.';
  }

  return (
    <div className={`tetris-result${won ? ' tetris-result--win' : ''}`} data-testid="tetris-result" role="status">
      <span className="tetris-result__eyebrow">{eyebrow}</span>
      <h2 className="tetris-result__headline">{headline}</h2>
      <p className="tetris-result__sub">{sub}</p>
    </div>
  );
}
