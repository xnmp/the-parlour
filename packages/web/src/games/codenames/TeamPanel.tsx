import type { Stage, Team, ViewSeat } from '@parlour/games/codenames/types.js';
import { Badge } from '../../components/Badge';
import { Panel } from '../../components/Panel';
import { PlayerChip } from '../../components/PlayerChip';
import { TEAM_LABEL } from './lib';
import './TeamPanel.css';

interface TeamPanelProps {
  team: Team;
  seats: readonly ViewSeat[];
  score: number;
  isActiveTeam: boolean;
  stage: Stage;
  you: string | null;
}

export function TeamPanel({ team, seats, score, isActiveTeam, stage, you }: TeamPanelProps) {
  const tone = team === 'red' ? 'coral' : 'teal';
  return (
    <Panel
      className={`cn-team cn-team--${team}`}
      data-testid={`codenames-roster-${team}`}
      heading={
        <div className="cn-team__head">
          <span>{TEAM_LABEL[team]}</span>
          <span data-testid={`codenames-score-${team}`}>
            <Badge tone={tone}>
              <span className="oldstyle">{score}</span> left
            </Badge>
          </span>
        </div>
      }
    >
      <div className="cn-team__roster">
        {seats.map((seat) => {
          const activeNow =
            isActiveTeam &&
            ((stage === 'clue' && seat.role === 'spymaster') ||
              (stage === 'guess' && seat.role === 'operative'));
          return (
            <PlayerChip
              key={seat.id}
              name={seat.name}
              isYou={seat.id === you}
              active={activeNow}
              trailing={
                seat.role === 'spymaster' ? (
                  <span className="cn-team__mark" title="Spymaster" aria-label="Spymaster">
                    ◆
                  </span>
                ) : undefined
              }
            />
          );
        })}
      </div>
    </Panel>
  );
}
