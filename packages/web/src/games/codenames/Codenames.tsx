import { useEffect, useRef } from 'react';
import type { Action, View } from '@parlour/games/codenames/engine.js';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { Board } from './Board';
import { sortBySeat, soundsForViewChange } from './lib';
import { TeamPanel } from './TeamPanel';
import { TurnPanel } from './TurnPanel';
import { WinnerBanner } from './WinnerBanner';
import './Codenames.css';

/**
 * The shell hands us `view`/`send` typed generically (the registry treats
 * every game opaquely). This is the one place that narrows them to
 * Codenames' real types; everything below this line is fully typed.
 */
export default function Codenames(props: GameUIProps) {
  const view = props.view as View;
  const send = (action: Action): void => props.send(action);

  // Sound cue for board reveals — keeps the guess's meaning for this viewer:
  // chime for your agents, womp for the other team's, a paper-flick for
  // bystanders, an ominous 'dread' swell the moment the assassin turns up.
  // Pure diff lives in lib.ts; see soundsForViewChange.
  const prevView = useRef<View | undefined>(undefined);
  useEffect(() => {
    for (const sound of soundsForViewChange(prevView.current, view, view.yourTeam)) {
      playSound(sound);
    }
    prevView.current = view;
  }, [view]);

  // Once the assassin has been touched, the room goes dark for everyone —
  // for the rest of this game. The card stays revealed in `view` for good,
  // so this holds through the winner banner without any extra state.
  const assassinRevealed = view.cards.some((c) => c.color === 'assassin');
  useAmbient(assassinRevealed ? 'assassin' : null);

  const redSeats = sortBySeat(
    view.seats.filter((s) => s.team === 'red'),
    props.players,
  );
  const blueSeats = sortBySeat(
    view.seats.filter((s) => s.team === 'blue'),
    props.players,
  );

  const isSpectator = props.you === null;
  const isSpymaster = view.yourRole === 'spymaster';
  const canGuess =
    view.winner === null &&
    view.yourRole === 'operative' &&
    view.yourTeam === view.turn.team &&
    view.turn.stage === 'guess';

  return (
    <div className="cn view-enter">
      {isSpectator && (
        <p className="cn__note" data-testid="codenames-spectator-note">
          You're on the bench tonight — watching both sides of the table.
        </p>
      )}
      {isSpymaster && view.winner === null && (
        <p className="cn__note cn__note--brass" data-testid="codenames-key-badge">
          ◆ You hold the key — the board's true colors are yours to see.
        </p>
      )}

      {view.winner !== null ? (
        <WinnerBanner
          winner={view.winner}
          score={view.score}
          you={props.you}
          yourTeam={view.yourTeam}
        />
      ) : (
        <TurnPanel turn={view.turn} yourRole={view.yourRole} yourTeam={view.yourTeam} send={send} />
      )}

      <div className="cn__table">
        <TeamPanel
          team="red"
          seats={redSeats}
          score={view.score.red}
          isActiveTeam={view.turn.team === 'red' && view.winner === null}
          stage={view.turn.stage}
          you={props.you}
        />
        <Board
          cards={view.cards}
          keyColors={view.key}
          canGuess={canGuess}
          onGuess={(index) => send({ type: 'guess', index })}
        />
        <TeamPanel
          team="blue"
          seats={blueSeats}
          score={view.score.blue}
          isActiveTeam={view.turn.team === 'blue' && view.winner === null}
          stage={view.turn.stage}
          you={props.you}
        />
      </div>
    </div>
  );
}
