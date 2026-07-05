import type { Action, Policy, PowerType, PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { Button } from '../../components/Button';
import { eligibleTargets, nameOf } from './helpers';
import { PolicyCard } from './PolicyCard';

/** The four executive powers: a private peek, a private investigation, a
 * special election handoff, and an execution. Only the sitting president
 * ever sees the interactive form; everyone else gets the narrated wait. */

interface PowerPanelProps {
  pendingPower: PowerType;
  canAct: boolean;
  government: { president: string; chancellor: string } | null;
  players: PublicPlayer[];
  investigated: string[];
  peek: Policy[] | null;
  send: (action: Action) => void;
}

const PROMPT: Record<PowerType, string> = {
  peek: 'Peek at the top of the deck.',
  investigate: "Choose a player to investigate their party loyalty.",
  'special-election': 'Call a Special Election — choose the next Presidential Candidate.',
  execute: 'Choose who to execute. There is no undoing this.',
};

const WAIT: Record<PowerType, (name: string) => string> = {
  peek: (n) => `President ${n} peers at the top of the deck…`,
  investigate: (n) => `President ${n} is investigating a player's loyalty.`,
  'special-election': (n) => `President ${n} is calling a Special Election.`,
  execute: (n) => `President ${n} is choosing who to execute.`,
};

export function PowerPanel({
  pendingPower,
  canAct,
  government,
  players,
  investigated,
  peek,
  send,
}: PowerPanelProps) {
  const presName = government ? nameOf(players, government.president) : 'The President';
  const president = government?.president ?? '';

  if (pendingPower === 'peek') {
    if (canAct && peek) {
      return (
        <div className="sh-panel sh-panel--power sh-panel--peek">
          <p className="sh-panel__prompt">{PROMPT.peek} These are the next three policies. Say nothing.</p>
          <div className="sh-hand">
            {peek.map((policy, i) => (
              <PolicyCard key={i} policy={policy} size="lg" />
            ))}
          </div>
          <Button variant="brass" data-testid="sh-power-ack" onClick={() => send({ type: 'usePower' })}>
            Return them to the deck
          </Button>
        </div>
      );
    }
    return (
      <div className="sh-panel sh-panel--power sh-panel--watch">
        <div className="sh-hand sh-hand--back">
          {[0, 1, 2].map((i) => (
            <PolicyCard key={i} policy="back" size="lg" />
          ))}
        </div>
        <p className="sh-panel__prompt">{WAIT.peek(presName)}</p>
      </div>
    );
  }

  if (!canAct) {
    return (
      <div className={`sh-panel sh-panel--power sh-panel--watch ${pendingPower === 'execute' ? 'sh-panel--grim' : ''}`}>
        <p className="sh-panel__prompt">{WAIT[pendingPower](presName)}</p>
      </div>
    );
  }

  const exclude = pendingPower === 'investigate' ? investigated : [];
  const targets = eligibleTargets(players, president, exclude);

  return (
    <div className={`sh-panel sh-panel--power ${pendingPower === 'execute' ? 'sh-panel--grim' : ''}`}>
      <p className="sh-panel__prompt">{PROMPT[pendingPower]}</p>
      <div className="sh-targets">
        {targets.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`sh-target ${pendingPower === 'execute' ? 'sh-target--grim' : ''}`}
            data-testid={`sh-power-target-${p.id}`}
            onClick={() => send({ type: 'usePower', target: p.id })}
          >
            {p.name}
          </button>
        ))}
        {targets.length === 0 && <p className="sh-panel__empty">No eligible players remain.</p>}
      </div>
    </div>
  );
}
