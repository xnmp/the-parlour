import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Action, View } from '@parlour/games/seven-wonders/engine.js';
import { Panel } from '../../components/Panel';
import { PlayerChip } from '../../components/PlayerChip';
import { useAmbient } from '../../lib/ambient';
import { playSound, type SoundName } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { HandCard } from './Card';
import { ActionSheet } from './ActionSheet';
import { PlayerBoard } from './PlayerBoard';
import { StatusBar, TableHub } from './Table';
import { MilitaryInterlude } from './Military';
import { Halikarnassos } from './Halikarnassos';
import { Scorecard } from './Scorecard';
import { formatLog, nameOf, neighbors, parseMilitaryResults, seatedOrder, type MilitaryLine } from './logic';
import './SevenWonders.css';

interface MilitaryOverlay {
  gen: number;
  age: number;
  results: MilitaryLine[];
}

const USE_LABEL: Record<'build' | 'wonder' | 'discard', string> = {
  build: 'Building',
  wonder: 'Wonder',
  discard: 'Discard',
};

/** The engine's structured narration, formatted — always something to read. */
function LogPanel({ lines }: { lines: readonly string[] }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <Panel heading="The chronicle" className="sw-log">
      {lines.length === 0 ? (
        <p className="sw-log__empty">The decks are cut and the first hands dealt — history awaits.</p>
      ) : (
        <ol className="sw-log__list" ref={ref}>
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/**
 * The shell types every game's props as the opaque `GameUIProps` (view:
 * unknown) so the registry can treat games uniformly. This is the single place
 * that narrows to 7 Wonders' real View/Action; everything below is fully typed.
 * Typing the export as `GameUIProps<View, Action>` would break the registry
 * via contravariance, so we keep the bare props and cast internally.
 */
export default function SevenWonders(raw: GameUIProps) {
  const view = raw.view as View;
  const send = (action: Action): void => raw.send(action);
  const { onEvent } = raw;

  // The game's standing mood — a warm Mediterranean dusk over the whole table,
  // always on while 7 Wonders is in play (not tied to any in-game condition).
  useAmbient('agora');

  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [military, setMilitary] = useState<MilitaryOverlay | null>(null);

  const lastSoundAt = useRef(0);
  const genRef = useRef(0);

  // Close the action sheet whenever the turn/phase moves on — derived during
  // render (the comparison pattern), never synchronised via an effect.
  const turnKey = `${view.age}-${view.turn}-${view.phase}`;
  const [lastTurnKey, setLastTurnKey] = useState(turnKey);
  if (turnKey !== lastTurnKey) {
    setLastTurnKey(turnKey);
    if (selected !== null) setSelected(null);
  }

  useEffect(() => {
    const playOnce = (name: SoundName): void => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastSoundAt.current < 80) return;
      lastSoundAt.current = now;
      playSound(name);
    };
    return onEvent((e) => {
      if (e.type === 'reveal') {
        playOnce('tap');
      } else if (e.type === 'military') {
        const results = parseMilitaryResults(e.results);
        const age = typeof e.age === 'number' ? e.age : view.age;
        genRef.current += 1;
        setMilitary({ gen: genRef.current, age, results });
        // One clunk per resolution event, not per token — the tug-of-war
        // tokens dropping into their slots, all at once.
        playOnce('clunk');
      }
    });
    // Subscription is mount-stable; the event itself carries age/results, so
    // there is nothing to re-subscribe on. (`view.age` is only a defensive
    // fallback for a malformed payload, which the engine never emits.)
  }, [onEvent]);

  const ended = view.phase === 'ended';
  const isPicking = view.phase === 'pick';
  const seated = seatedOrder(view.players);
  const n = seated.length;
  const myIdx = view.you !== null ? seated.findIndex((p) => p.id === view.you) : -1;
  const me = myIdx >= 0 ? seated[myIdx] : null;
  const nb = myIdx >= 0 ? neighbors(myIdx, n) : null;
  const leftId = nb ? seated[nb.left]!.id : null;
  const rightId = nb ? seated[nb.right]!.id : null;

  const opponents = seated.filter((p) => p.id !== view.you);
  const waiting = new Set(view.waitingOn);
  const myHand = view.hand;
  const myPick = view.pick;
  const halik = view.halikarnassos;
  const isSpectator = view.you === null;

  const neighborTag = (id: string): 'left' | 'right' | null =>
    id === leftId ? 'left' : id === rightId ? 'right' : null;

  const toggleBoard = (id: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openSheet = (i: number): void => {
    if (!isPicking || myHand === null) return;
    setSelected((cur) => (cur === i ? null : i));
  };

  const confirmPick = (use: 'build' | 'wonder' | 'discard', olympia: boolean): void => {
    if (selected === null) return;
    send({ type: 'pick', handIndex: selected, use, olympia });
    setSelected(null);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastSoundAt.current >= 80) {
      lastSoundAt.current = now;
      playSound('tap');
    }
  };

  const chooseDiscard = (discardIndex: number): void => {
    send({ type: 'discardBuild', discardIndex });
    playSound('chime');
  };

  // Phase prompt (sw-phase).
  let prompt: string;
  if (ended) {
    prompt = 'The final tallies are in — see how the ages fell.';
  } else if (view.phase === 'halikarnassos' && halik) {
    prompt =
      halik.chooser === view.you
        ? 'Halikarnassos rises — recover a structure from the discard pile.'
        : `${nameOf(view, halik.chooser)} is sifting the discard pile…`;
  } else if (isSpectator) {
    prompt = 'You are at the rail — watch the civilizations take shape.';
  } else if (myPick !== null) {
    prompt =
      waiting.size > 0
        ? `Locked in. Waiting on ${waiting.size} rival${waiting.size === 1 ? '' : 's'} to commit…`
        : 'Locked in — resolving the turn…';
  } else {
    prompt = 'Your hand is dealt — choose a card and how to play it.';
  }

  const selectedHc = selected !== null && myHand ? myHand[selected] : null;
  const logLines = formatLog(view);

  return (
    <div className="sw felt view-enter">
      <StatusBar age={view.age} turn={view.turn} prompt={prompt} />

      {ended && view.scores && view.winners && view.summary !== null ? (
        <Scorecard
          scores={view.scores}
          winners={view.winners}
          summary={view.summary}
          players={view.players}
          you={view.you}
        />
      ) : (
        <>
          <section className="sw-table" aria-label="The table">
            <TableHub
              passDirection={view.passDirection}
              age={view.age}
              turn={view.turn}
              discardCount={view.discardCount}
              waitingCount={waiting.size}
              seats={n}
            />
            <div className="sw-ring">
              {opponents.length === 0 ? (
                <p className="sw-ring__solo">No rivals seated yet — the table is still filling.</p>
              ) : (
                opponents.map((p) => (
                  <PlayerBoard
                    key={p.id}
                    player={p}
                    isYou={false}
                    neighbor={neighborTag(p.id)}
                    waiting={waiting.has(p.id)}
                    expanded={expanded.has(p.id)}
                    onToggleExpand={toggleBoard}
                  />
                ))
              )}
            </div>
          </section>

          {me && (
            <section className="sw-self" aria-label="Your civilization">
              <div className="sw-self__label">Your civilization</div>
              <PlayerBoard
                player={me}
                isYou
                neighbor={null}
                waiting={waiting.has(me.id)}
                expanded={expanded.has(me.id)}
                onToggleExpand={toggleBoard}
              />
            </section>
          )}

          {myHand && myHand.length > 0 && (
            <section className={`sw-hand-area ${isPicking ? '' : 'sw-hand-area--locked'}`} aria-label="Your hand">
              <div className="sw-hand" role="group" aria-label={`${myHand.length} cards in hand`}>
                {myHand.map((hc, i) => {
                  const off = i - (myHand.length - 1) / 2;
                  const fanStyle = {
                    '--i': i,
                    '--n': myHand.length,
                    '--off': off,
                    '--mag': Math.abs(off),
                  } as CSSProperties;
                  return (
                    <HandCard
                      key={`${hc.card.name}-${i}`}
                      hc={hc}
                      index={i}
                      fanStyle={fanStyle}
                      picked={myPick?.handIndex === i}
                      pickLabel={myPick?.handIndex === i ? USE_LABEL[myPick.use] : null}
                      onOpen={openSheet}
                    />
                  );
                })}
              </div>

              {isPicking && waiting.size > 0 && (
                <div className="sw-waiting" data-testid="sw-waiting">
                  <span className="sw-waiting__lead">
                    {myPick !== null ? 'You’re committed. Waiting on' : 'Still to commit'}
                  </span>
                  <span className="sw-waiting__chips">
                    {[...waiting].map((id) => (
                      <PlayerChip key={id} name={nameOf(view, id)} size={24} isYou={id === view.you} />
                    ))}
                  </span>
                </div>
              )}
            </section>
          )}

          {isSpectator && (
            <p className="sw-spectator">You’re spectating — no hand is dealt to the rail, only the table in full view.</p>
          )}
        </>
      )}

      {selectedHc && me && (
        <ActionSheet
          hc={selectedHc}
          index={selected!}
          wonder={me.wonder}
          olympiaAvailable={view.olympiaAvailable}
          onConfirm={confirmPick}
          onClose={() => setSelected(null)}
        />
      )}

      {halik && halik.chooser === view.you && me && (
        <Halikarnassos discardPile={halik.discardPile} city={me.city} onBuild={chooseDiscard} />
      )}

      {military && (
        <MilitaryInterlude
          key={military.gen}
          age={military.age}
          results={military.results}
          you={view.you}
          players={view.players}
          onDismiss={() => setMilitary(null)}
        />
      )}

      <LogPanel lines={logLines} />
    </div>
  );
}
