/**
 * The age-end military interlude: each of the viewer's two neighbour duels
 * resolves as a tug-of-war meter, the knob settling toward whoever fielded
 * more shields, with the awarded token called out. Spectators see every
 * player's net token swing instead.
 */

import type { CSSProperties } from 'react';
import type { PublicPlayer } from '@parlour/games/seven-wonders/engine.js';
import { Button } from '../../components/Button';
import { roman, tugFraction, viewerMilitary, type MilitaryLine } from './logic';
import { ShieldIcon } from './icons';

interface MilitaryInterludeProps {
  age: number;
  results: readonly MilitaryLine[];
  you: string | null;
  players: readonly PublicPlayer[];
  onDismiss: () => void;
}

function tokenText(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return '±0';
}

function Tug({
  side,
  line,
  mineShields,
  theirShields,
  theirName,
}: {
  side: 'west' | 'east';
  line: MilitaryLine | null;
  mineShields: number;
  theirShields: number;
  theirName: string;
}) {
  if (!line) return null;
  const frac = tugFraction(mineShields, theirShields);
  return (
    <div className="sw-tug" data-outcome={line.outcome}>
      <div className="sw-tug__caption">
        Your <strong>{side}</strong> flank vs {theirName}
      </div>
      <div className="sw-tug__row">
        <span className="sw-tug__end sw-tug__end--me">
          <ShieldIcon size={15} />
          <span className="oldstyle">{mineShields}</span>
        </span>
        <span className="sw-tug__track">
          <span className="sw-tug__rope" style={{ '--frac': frac } as CSSProperties} />
          <span className="sw-tug__knob" style={{ '--frac': frac } as CSSProperties} aria-hidden="true" />
        </span>
        <span className="sw-tug__end sw-tug__end--them">
          <ShieldIcon size={15} />
          <span className="oldstyle">{theirShields}</span>
        </span>
      </div>
      <div className={`sw-tug__token sw-tug__token--${line.outcome}`}>
        {line.outcome === 'win' ? 'Victory' : line.outcome === 'loss' ? 'Defeat' : 'Stalemate'}
        <span className="sw-tug__delta oldstyle">{tokenText(line.delta)}</span>
      </div>
    </div>
  );
}

export function MilitaryInterlude({ age, results, you, players, onDismiss }: MilitaryInterludeProps) {
  const shieldsById = new Map(players.map((p) => [p.id, p.shields] as const));
  const nameById = new Map(players.map((p) => [p.id, p.name] as const));

  const isSpectator = you === null;
  const mine = viewerMilitary(results, you);
  const myShields = you !== null ? (shieldsById.get(you) ?? 0) : 0;

  // Net token swing per player, for the spectator summary.
  const netById = new Map<string, number>();
  for (const r of results) netById.set(r.player, (netById.get(r.player) ?? 0) + r.delta);

  return (
    <div className="sw-mil-backdrop" role="presentation" onClick={onDismiss}>
      <div
        className="sw-mil"
        role="dialog"
        aria-modal="true"
        aria-label={`Age ${roman(age)} military resolution`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sw-mil__head">
          <span className="sw-mil__kicker">The horns sound</span>
          <h3 className="sw-mil__title">Age {roman(age)} conflicts settled</h3>
        </div>

        {!isSpectator ? (
          <div className="sw-mil__tugs">
            <Tug
              side="west"
              line={mine.left}
              mineShields={myShields}
              theirShields={mine.left ? (shieldsById.get(mine.left.neighbor) ?? 0) : 0}
              theirName={mine.left ? (nameById.get(mine.left.neighbor) ?? 'neighbour') : ''}
            />
            <Tug
              side="east"
              line={mine.right}
              mineShields={myShields}
              theirShields={mine.right ? (shieldsById.get(mine.right.neighbor) ?? 0) : 0}
              theirName={mine.right ? (nameById.get(mine.right.neighbor) ?? 'neighbour') : ''}
            />
          </div>
        ) : (
          <ul className="sw-mil__spectate">
            {players.map((p) => {
              const net = netById.get(p.id) ?? 0;
              return (
                <li key={p.id} className={`sw-mil__srow ${net > 0 ? 'is-up' : net < 0 ? 'is-down' : ''}`}>
                  <span>{p.name}</span>
                  <span className="sw-mil__snet">
                    <ShieldIcon size={13} />
                    <span className="oldstyle">{p.shields}</span>
                    <span className="sw-mil__sdelta oldstyle">{tokenText(net)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="sw-mil__foot">
          <Button variant="brass" onClick={onDismiss}>
            Onward
          </Button>
        </div>
      </div>
    </div>
  );
}
