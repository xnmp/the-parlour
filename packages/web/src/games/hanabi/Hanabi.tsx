import { useEffect, useRef, useState } from 'react';
import type { Action, Clue, Color, OtherViewCard, View } from '@parlour/games/hanabi/engine.js';
import { Panel } from '../../components/Panel';
import { playSound, type SoundName } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { Controls } from './Controls';
import { EndScreen } from './EndScreen';
import { OtherHandPanel, OwnHand } from './HandRow';
import { COLORS, groupDiscardByColor, isOtherCard, type Selection } from './logic';
import { DeckPile, DiscardPile, FusesRow, StackTile, TokensRow } from './Table';
import './Hanabi.css';

/** A ripple in progress: which hand, which indices, and a generation so the CSS animation replays. */
interface RippleState {
  gen: number;
  playerId: string;
  indices: ReadonlySet<number>;
}

interface BurstState {
  id: number;
  color: Color;
}

/** The move log — the engine's own narration, always available regardless of chat history. */
function LogPanel({ log }: { log: readonly string[] }) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  return (
    <Panel heading="The night's programme" className="hb-log">
      {log.length === 0 ? (
        <p className="hb-log__empty">Nothing's happened yet — the curtain just went up.</p>
      ) : (
        <ol className="hb-log__list" ref={listRef}>
          {log.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/**
 * The shell hands us `view`/`send` typed generically (the registry treats
 * every game opaquely). This is the one place that narrows them to Hanabi's
 * real types; everything below this line is fully typed.
 */
export default function Hanabi(raw: GameUIProps) {
  const view = raw.view as View;
  const send = (action: Action): void => raw.send(action);
  const { onEvent } = raw;

  const [selection, setSelection] = useState<Selection>(null);
  const [expandedOwn, setExpandedOwn] = useState<ReadonlySet<number>>(new Set());
  const [expandedDiscard, setExpandedDiscard] = useState<ReadonlySet<Color>>(new Set());
  const [ripple, setRipple] = useState<RippleState | null>(null);
  const [bursts, setBursts] = useState<BurstState[]>([]);
  const [fuseFlareGen, setFuseFlareGen] = useState(0);

  const genRef = useRef(0);
  const lastSoundAtRef = useRef(0);

  // Reset any in-progress selection the moment the turn moves on (or the game
  // ends) — computed during render, not synced via an effect.
  const turnKey = `${view.currentPlayer}|${view.ended}`;
  const [lastTurnKey, setLastTurnKey] = useState(turnKey);
  if (turnKey !== lastTurnKey) {
    setLastTurnKey(turnKey);
    if (selection !== null) setSelection(null);
  }

  useEffect(() => {
    const playOnce = (name: SoundName): void => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastSoundAtRef.current < 80) return;
      lastSoundAtRef.current = now;
      playSound(name);
    };
    const nextGen = (): number => {
      genRef.current += 1;
      return genRef.current;
    };

    return onEvent((e) => {
      if (e.type === 'clued') {
        const target = typeof e.target === 'string' ? e.target : null;
        const touched = Array.isArray(e.touched)
          ? e.touched.filter((n): n is number => typeof n === 'number')
          : [];
        if (target && touched.length > 0) {
          setRipple({ gen: nextGen(), playerId: target, indices: new Set(touched) });
          playOnce('chime');
        }
      } else if (e.type === 'played') {
        playOnce(e.ok === true ? 'tap' : 'womp');
        if (e.ok === false) setFuseFlareGen((g) => g + 1);
      } else if (e.type === 'fireworks') {
        const color = typeof e.color === 'string' ? e.color : null;
        if (color && (COLORS as readonly string[]).includes(color)) {
          setBursts((bs) => [...bs, { id: nextGen(), color: color as Color }]);
          playOnce('fanfare');
        }
      }
    });
  }, [onEvent]);

  const currentPlayerName = view.players.find((p) => p.id === view.currentPlayer)?.name ?? 'Someone';
  const isYourTurn = view.you !== null && view.you === view.currentPlayer && !view.ended;
  const myHand = view.you !== null ? (view.hands.find((h) => h.playerId === view.you) ?? null) : null;
  const otherHands = view.hands.filter((h) => h.playerId !== view.you);
  const discardGroups = groupDiscardByColor(view.discard);

  const targetHandCards: OtherViewCard[] =
    selection?.kind === 'target'
      ? (view.hands.find((h) => h.playerId === selection.playerId)?.cards.filter(isOtherCard) ?? [])
      : [];

  const rippleKeyFor = (playerId: string, index: number): number =>
    ripple !== null && ripple.playerId === playerId && ripple.indices.has(index) ? ripple.gen : 0;

  const toggleExpandOwn = (index: number): void => {
    setExpandedOwn((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleDiscardGroup = (color: Color): void => {
    setExpandedDiscard((prev) => {
      const next = new Set(prev);
      if (next.has(color)) next.delete(color);
      else next.add(color);
      return next;
    });
  };

  const selectOwnCard = (index: number): void => {
    if (!isYourTurn) return;
    setSelection((sel) => (sel?.kind === 'card' && sel.index === index ? null : { kind: 'card', index }));
  };

  const selectTarget = (playerId: string, playerName: string): void => {
    if (!isYourTurn || !view.legalClueTargets.includes(playerId)) return;
    setSelection((sel) =>
      sel?.kind === 'target' && sel.playerId === playerId ? null : { kind: 'target', playerId, playerName, clue: null },
    );
  };

  const pickClue = (clue: Clue): void => {
    setSelection((sel) => {
      if (!sel || sel.kind !== 'target') return sel;
      const same =
        sel.clue !== null &&
        (clue.kind === 'color'
          ? sel.clue.kind === 'color' && sel.clue.color === clue.color
          : sel.clue.kind === 'rank' && sel.clue.rank === clue.rank);
      return { ...sel, clue: same ? null : clue };
    });
  };

  const cancelSelection = (): void => setSelection(null);

  const playSelected = (): void => {
    if (selection?.kind === 'card') {
      send({ type: 'play', index: selection.index });
      setSelection(null);
    }
  };

  const discardSelected = (): void => {
    if (selection?.kind === 'card' && view.canDiscard) {
      send({ type: 'discard', index: selection.index });
      setSelection(null);
    }
  };

  const giveClue = (): void => {
    if (selection?.kind === 'target' && selection.clue) {
      send({ type: 'clue', target: selection.playerId, clue: selection.clue });
      setSelection(null);
    }
  };

  const turnText = view.ended
    ? 'The show has ended.'
    : isYourTurn
      ? "It's your turn — play, discard, or give a clue."
      : `${currentPlayerName}'s turn.`;

  return (
    <div className="hanabi view-enter">
      <div className="hb-status">
        <div className="hb-turn" data-testid="hanabi-turn" aria-live="polite">
          {turnText}
        </div>
        {view.finalRoundTurnsRemaining !== null && !view.ended && (
          <div className="hb-final-banner" role="status">
            <strong>Last orders</strong> — {view.finalRoundTurnsRemaining} turn
            {view.finalRoundTurnsRemaining === 1 ? '' : 's'} remain.
          </div>
        )}
        {view.you === null && !view.ended && (
          <p className="hb-spectator-note">You're watching from the bench — every hand is laid face-up for you.</p>
        )}
      </div>

      {view.ended && (
        <EndScreen view={view} onFinish={view.you !== null ? () => send({ type: 'finish' }) : null} />
      )}

      {!view.ended && (
        <div className="hb-hands-row hb-hands-row--others">
          {otherHands.map((hand) => (
            <OtherHandPanel
              key={hand.playerId}
              hand={hand}
              isCurrentTurn={hand.playerId === view.currentPlayer}
              isTargeted={selection?.kind === 'target' && selection.playerId === hand.playerId}
              canTarget={isYourTurn && view.legalClueTargets.includes(hand.playerId) && hand.cards.length > 0}
              onSelectTarget={() => selectTarget(hand.playerId, hand.playerName)}
              rippleKeyFor={(i) => rippleKeyFor(hand.playerId, i)}
            />
          ))}
        </div>
      )}

      <div className="hb-table">
        <div className="hb-stacks">
          {COLORS.map((color) => {
            const burst = bursts.find((b) => b.color === color) ?? null;
            return (
              <StackTile
                key={color}
                color={color}
                value={view.stacks[color]}
                burstId={burst?.id ?? null}
                onBurstDone={() => burst && setBursts((bs) => bs.filter((b) => b.id !== burst.id))}
              />
            );
          })}
        </div>
        <div className="hb-table__aux">
          <DeckPile count={view.deckCount} urgent={view.finalRoundTurnsRemaining !== null} />
          <DiscardPile groups={discardGroups} expanded={expandedDiscard} onToggle={toggleDiscardGroup} />
        </div>
        <div className="hb-tokens-row">
          <TokensRow tokens={view.clueTokens} />
          <FusesRow fuses={view.fuseTokens} flareGen={fuseFlareGen} />
        </div>
      </div>

      {!view.ended && myHand && (
        <div className="hb-hands-row hb-hands-row--own">
          <OwnHand
            hand={myHand}
            selectedIndex={selection?.kind === 'card' ? selection.index : null}
            expanded={expandedOwn}
            interactive={isYourTurn}
            rippleKeyFor={(i) => rippleKeyFor(myHand.playerId, i)}
            onSelect={selectOwnCard}
            onToggleExpand={toggleExpandOwn}
          />
        </div>
      )}

      {!view.ended && (
        <Panel
          heading={isYourTurn ? 'Your move' : view.you === null ? 'Spectating' : 'Waiting'}
          className="hb-controls-panel"
        >
          {isYourTurn ? (
            <Controls
              selection={selection}
              canDiscard={view.canDiscard}
              targetHand={targetHandCards}
              onPlay={playSelected}
              onDiscard={discardSelected}
              onPickClue={pickClue}
              onGiveClue={giveClue}
              onCancel={cancelSelection}
            />
          ) : (
            <p className="hb-controls__hint">
              {view.you === null ? "You're spectating — sit back and enjoy the show." : `Waiting on ${currentPlayerName}…`}
            </p>
          )}
        </Panel>
      )}

      <LogPanel log={view.log} />
    </div>
  );
}
