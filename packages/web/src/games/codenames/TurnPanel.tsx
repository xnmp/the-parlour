import type { Action } from '@parlour/games/codenames/engine.js';
import type { Role, Team, ViewTurn } from '@parlour/games/codenames/types.js';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { ClueForm } from './ClueForm';
import { guessesLeftLabel, TEAM_LABEL } from './lib';
import './TurnPanel.css';

interface TurnPanelProps {
  turn: ViewTurn;
  yourRole: Role | null;
  yourTeam: Team | null;
  send: (action: Action) => void;
}

function statusLine(
  turn: ViewTurn,
  onActiveTeam: boolean,
  amSpymaster: boolean,
  amOperative: boolean,
): string {
  const teamName = TEAM_LABEL[turn.team];
  if (turn.stage === 'clue') {
    if (amSpymaster && onActiveTeam) return 'Your move — give your team a clue.';
    if (amOperative && onActiveTeam) return "Your spymaster is choosing a clue…";
    return `${teamName}'s spymaster is choosing a clue…`;
  }
  // stage === 'guess'
  if (amOperative && onActiveTeam) return 'Your team is guessing. Click a word, or end the turn.';
  if (amSpymaster && onActiveTeam) return 'Your operatives are guessing — sit tight.';
  return `${teamName}'s operatives are guessing.`;
}

export function TurnPanel({ turn, yourRole, yourTeam, send }: TurnPanelProps) {
  const onActiveTeam = yourTeam !== null && yourTeam === turn.team;
  const amSpymaster = yourRole === 'spymaster';
  const amOperative = yourRole === 'operative';
  const tone = turn.team === 'red' ? 'coral' : 'teal';

  return (
    <Panel className="cn-turn" data-testid="codenames-turn">
      <div className="cn-turn__row">
        <Badge tone={tone}>{TEAM_LABEL[turn.team]}'s turn</Badge>
        <span className="cn-turn__status">{statusLine(turn, onActiveTeam, amSpymaster, amOperative)}</span>
      </div>

      {turn.stage === 'guess' && turn.clue && (
        <div className="cn-turn__clue" data-testid="codenames-clue-banner">
          <span className="cn-turn__clue-word">{turn.clue.word.toUpperCase()}</span>
          <span className="cn-turn__clue-count oldstyle">for {turn.clue.count}</span>
          <span className="cn-turn__guesses-left">{guessesLeftLabel(turn.guessesLeft)}</span>
        </div>
      )}

      {turn.stage === 'clue' && amSpymaster && onActiveTeam && (
        <ClueForm onSubmit={(word, count) => send({ type: 'clue', word, count })} />
      )}

      {turn.stage === 'guess' && amOperative && onActiveTeam && (
        <div className="cn-turn__actions">
          <Button
            variant="quiet"
            data-testid="codenames-end-guessing"
            onClick={() => send({ type: 'endGuessing' })}
          >
            End guessing
          </Button>
        </div>
      )}
    </Panel>
  );
}
