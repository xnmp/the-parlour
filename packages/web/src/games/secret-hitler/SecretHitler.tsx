import { useEffect, useRef, useState } from 'react';
import type { Action, Ballot, Phase, View } from '@parlour/games/secret-hitler/engine.js';
import type { GameUIProps } from '../registry';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import { BallotBoard } from './BallotBoard';
import { ElectionPanel } from './ElectionPanel';
import { PHASE_LABEL, nameOf, soundsForViewChange } from './helpers';
import { InvestigationReveal } from './InvestigationReveal';
import { Ledger } from './Ledger';
import { LegislativePanel } from './LegislativePanel';
import { NominationPanel } from './NominationPanel';
import { PlayerStrip } from './PlayerStrip';
import { PolicyCard } from './PolicyCard';
import { PolicyTrack } from './PolicyTrack';
import { PowerPanel } from './PowerPanel';
import { RoleCard } from './RoleCard';
import { Tracker } from './Tracker';
import { WinScreen } from './WinScreen';
import './SecretHitler.css';

/**
 * Secret Hitler — the table. Almost everything here is a direct read of
 * `view`: the server already redacts per-viewer knowledge (role, hands,
 * investigation results, spectator emptiness), so the component's own state
 * is limited to a handful of ephemeral, purely-local UI concerns —
 * remembering which way *you* just voted, replaying the ballot flip when a
 * new election concludes, noticing a veto got refused this round, and
 * gating the private investigation dossier until it's acknowledged.
 *
 * The registry keeps `view`/`send` opaque (`unknown` / `{ type: string }`) so
 * every game can share one shell type; this is the one seam where we assert
 * the concrete shapes this engine actually sends.
 */
export default function SecretHitler(props: GameUIProps) {
  const view = props.view as View;
  const send = props.send as (action: Action) => void;
  const you = props.you;

  // Only Hitler sees the room turn ominous — a private jolt of dread nobody
  // else at the table shares. (Cleared at game end, when roles are public.)
  useAmbient(view.yourRole === 'hitler' && !view.winner ? 'hitler' : null);

  // Sound cues driven by what changed since the last render (executions,
  // policy reveals, ballot flips, tracker clunks, power prompts) — see
  // helpers.soundsForViewChange. Game end is excluded there; the shell
  // already plays a fanfare on `gameEnded`.
  const prevView = useRef<View | undefined>(undefined);
  useEffect(() => {
    for (const sound of soundsForViewChange(prevView.current, view)) playSound(sound);
    prevView.current = view;
  }, [view]);

  // Reset the "how did I vote" memory whenever a new chancellor is nominated.
  const [voteSession, setVoteSession] = useState<string | null>(view.chancellorNominee);
  const [myVote, setMyVote] = useState<boolean | null>(null);
  if (view.chancellorNominee !== voteSession) {
    setVoteSession(view.chancellorNominee);
    setMyVote(null);
  }

  // Replay the simultaneous ja/nein flip whenever a fresh set of ballots arrives.
  const [seenBallots, setSeenBallots] = useState<Ballot[] | null>(view.lastBallots);
  const [ballotRevealKey, setBallotRevealKey] = useState(0);
  if (view.lastBallots !== seenBallots) {
    setSeenBallots(view.lastBallots);
    if (view.lastBallots) setBallotRevealKey((k) => k + 1);
  }

  // A veto proposal was just refused iff we arrived at legislative-chancellor
  // *from* veto-pending; any other route into that phase means a fresh hand.
  const [prevPhase, setPrevPhase] = useState<Phase>(view.phase);
  const [vetoRefusedThisRound, setVetoRefusedThisRound] = useState(false);
  if (view.phase !== prevPhase) {
    const refused = prevPhase === 'veto-pending' && view.phase === 'legislative-chancellor';
    setPrevPhase(view.phase);
    setVetoRefusedThisRound(refused);
  }

  // A new investigation result opens the private dossier until dismissed.
  const [invSeen, setInvSeen] = useState(view.investigations.length);
  const [invOpen, setInvOpen] = useState(false);
  if (view.investigations.length > invSeen) {
    setInvSeen(view.investigations.length);
    setInvOpen(true);
  }

  const playerCount = view.players.length;

  if (view.phase === 'ended' && view.winner) {
    return (
      <div className="sh view-enter" data-you={you ?? undefined}>
        <WinScreen winner={view.winner} winReason={view.winReason ?? ''} roles={view.roles ?? []} players={view.players} you={you} />
        <div className="sh__tracks sh__tracks--final">
          <PolicyTrack team="liberal" filled={view.enacted.liberal} total={5} playerCount={playerCount} testId="sh-liberal-track" />
          <PolicyTrack team="fascist" filled={view.enacted.fascist} total={6} playerCount={playerCount} testId="sh-fascist-track" />
        </div>
        <Ledger log={view.log} limit={12} />
      </div>
    );
  }

  const waitingNames = view.waitingOn.map((id) => nameOf(view.players, id));
  const youAreWaited = you != null && view.waitingOn.includes(you);

  const investigationLatest = view.investigations[view.investigations.length - 1] ?? null;

  return (
    <div className="sh view-enter" data-you={you ?? undefined}>
      <div className="sh__topbar">
        <div className="sh-phase" data-testid="sh-phase" data-phase={view.phase}>
          {PHASE_LABEL[view.phase]}
        </div>
        <div className={`sh-waiting ${youAreWaited ? 'sh-waiting--you' : ''}`}>
          {waitingNames.length === 0
            ? 'Between rounds…'
            : youAreWaited
              ? waitingNames.length === 1
                ? "Waiting on you."
                : `Waiting on you and ${waitingNames.length - 1} other${waitingNames.length - 1 === 1 ? '' : 's'}.`
              : `Waiting on ${waitingNames.join(', ')}.`}
        </div>
      </div>

      <div className="sh__board">
        <div className="sh__tracks">
          <PolicyTrack team="liberal" filled={view.enacted.liberal} total={5} playerCount={playerCount} testId="sh-liberal-track" />
          <Tracker value={view.electionTracker} testId="sh-tracker" />
          <PolicyTrack team="fascist" filled={view.enacted.fascist} total={6} playerCount={playerCount} testId="sh-fascist-track" />
        </div>

        <div className="sh__deckrow">
          <div className="sh-pile">
            <PolicyCard policy="back" size="sm" />
            <div className="sh-pile__meta">
              <span className="sh-pile__count mono">{view.deckCount}</span>
              <span className="sh-pile__label">Deck</span>
            </div>
          </div>
          <div className="sh-pile">
            <PolicyCard policy="back" size="sm" />
            <div className="sh-pile__meta">
              <span className="sh-pile__count mono">{view.discardCount}</span>
              <span className="sh-pile__label">Discard</span>
            </div>
          </div>
        </div>

        <PlayerStrip
          players={view.players}
          you={you}
          presidentCandidate={view.presidentCandidate}
          chancellorNominee={view.chancellorNominee}
          government={view.government}
          termLimited={view.termLimited}
          investigated={view.investigated}
          waitingOn={view.waitingOn}
          showCandidate={view.phase === 'nomination' || view.phase === 'election'}
        />

        <BallotBoard
          phase={view.phase}
          players={view.players}
          waitingOn={view.waitingOn}
          lastBallots={view.lastBallots}
          revealKey={ballotRevealKey}
        />
      </div>

      <div className="sh__columns">
        <div className="sh__main">
          {invOpen && investigationLatest ? (
            <InvestigationReveal
              targetName={nameOf(view.players, investigationLatest.target)}
              party={investigationLatest.party}
              onAck={() => setInvOpen(false)}
            />
          ) : view.phase === 'nomination' ? (
            <NominationPanel
              canAct={view.canAct}
              players={view.players}
              candidate={view.presidentCandidate}
              termLimited={view.termLimited}
              send={send}
            />
          ) : view.phase === 'election' ? (
            <ElectionPanel
              canAct={view.canAct}
              myVote={myVote}
              candidate={view.presidentCandidate}
              nominee={view.chancellorNominee}
              players={view.players}
              onVote={(ja) => {
                setMyVote(ja);
                send({ type: 'vote', ja });
              }}
            />
          ) : view.phase === 'legislative-president' ||
            view.phase === 'legislative-chancellor' ||
            view.phase === 'veto-pending' ? (
            <LegislativePanel
              phase={view.phase}
              canAct={view.canAct}
              yourHand={view.yourHand}
              government={view.government}
              players={view.players}
              vetoAvailable={view.enacted.fascist >= 5}
              vetoRefusedThisRound={vetoRefusedThisRound}
              send={send}
            />
          ) : view.phase === 'power' && view.pendingPower ? (
            <PowerPanel
              pendingPower={view.pendingPower}
              canAct={view.canAct}
              government={view.government}
              players={view.players}
              investigated={view.investigated}
              peek={view.peek}
              send={send}
            />
          ) : null}
        </div>

        <div className="sh__side">
          <RoleCard yourRole={view.yourRole} fascists={view.fascists} hitler={view.hitler} players={view.players} />
          <Ledger log={view.log} />
        </div>
      </div>
    </div>
  );
}
