import { useEffect, useRef, useState } from 'react';
import type { View } from '@parlour/games/tetris/engine.js';
import type { Action } from '@parlour/games/tetris/engine.js';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import type { BoardHandle } from './BoardCanvas';
import { BoardCanvas } from './BoardCanvas';
import { ControlStrip } from './ControlStrip';
import { isInDanger } from './danger';
import { GarbageMeter } from './GarbageMeter';
import { useReducedMotion, useSmoothTime } from './hooks';
import { KeysLegend } from './KeysLegend';
import { OpponentsGrid } from './OpponentsGrid';
import { HoldBox, NextQueue } from './Pieces';
import { ResultBanner } from './ResultBanner';
import { Sidebar } from './Sidebar';
import { useTetrisInput } from './useTetrisInput';
import './Tetris.css';

const CELL = 24; // your board, px
const MINI_CELL = 8; // opponent minis
const SPECTATE_CELL = 13; // benched: watch every board mid-size
const SHAKE_MS = 100;
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Tetris Royale — the parlour's most real-time table. The server ticks at 10Hz
 * and is authoritative; we render from the view, translate held keys into
 * discrete actions (see {@link useTetrisInput}), and layer the flourishes:
 * line-clear flash, hard-drop trail, throbbing garbage meter, KO stamps, and a
 * 2px screen shake on tetris/KO — all disabled under reduced motion.
 */
export default function Tetris(props: GameUIProps) {
  const view = props.view as View;
  const you = props.you;
  const send = (a: Action): void => props.send(a);

  const self = view.you;
  const alive = self?.alive ?? false;
  const playing = !view.ended && you !== null && !!self && alive;

  const reducedMotion = useReducedMotion();
  const elapsedMs = useSmoothTime(view.timeMs, !view.ended);

  // Your stack, your problem — only a seated, still-playing player gets the
  // room's edges heating up (never spectators, and it clears the instant the
  // stack drops back down, you're knocked out, or the match ends).
  useAmbient(playing && isInDanger(self?.board) ? 'danger' : null);

  const boardRef = useRef<BoardHandle>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const youRef = useRef(you);
  youRef.current = you;

  const [flashKey, setFlashKey] = useState(0);
  const [shake, setShake] = useState(false);
  const [attackFlash, setAttackFlash] = useState<Record<string, number>>({});
  const lastSound = useRef(0);
  const shakeTimer = useRef(0);

  // Local hard-drop trail: read the live piece and streak its columns down.
  const onHardDrop = (): void => {
    const active = viewRef.current.you?.active;
    if (active) boardRef.current?.spawnTrail(active.cells, active.y, active.ghostY, active.kind);
  };

  useTetrisInput({ enabled: playing, send, onHardDrop });

  // Event flourishes + sound. Mounted once; reads live state through refs.
  const onEvent = props.onEvent;
  useEffect(() => {
    const cue = (name: Parameters<typeof playSound>[0]): void => {
      const t = now();
      if (t - lastSound.current < 80) return; // global 80ms debounce
      lastSound.current = t;
      playSound(name);
    };
    const shakeNow = (): void => {
      if (reducedMotion.current) return;
      setShake(true);
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(false), SHAKE_MS);
    };
    return onEvent((e) => {
      const me = youRef.current;
      if (e.type === 'clear' && e.player === me) {
        const lines = typeof e.lines === 'number' ? e.lines : 0;
        if (!reducedMotion.current) setFlashKey((k) => k + 1);
        if (lines >= 4) {
          cue('chime');
          shakeNow();
        } else {
          cue('tap');
        }
      } else if (e.type === 'ko') {
        if (e.player === me) cue('womp');
        else if (e.by === me) cue('chime');
        else cue('tap');
        shakeNow();
      } else if (e.type === 'attack') {
        const target = typeof e.target === 'string' ? e.target : null;
        if (target) setAttackFlash((m) => ({ ...m, [target]: (m[target] ?? 0) + 1 }));
        if (target === me) cue('tap');
      }
    });
  }, [onEvent, reducedMotion]);

  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);

  const isSpectator = you === null || self === null;

  // ── Spectator: benched, watch-only, every board mid-size ─────────────────
  if (isSpectator) {
    return (
      <div className="tetris view-enter">
        {view.ended && <ResultBanner standings={view.standings} you={you} />}
        <p className="tetris__bench-note" data-testid="tetris-spectator-note">
          On the bench tonight — watching every stack fall.
        </p>
        <div className="tetris__layout tetris__layout--spectate">
          <Sidebar
            standings={view.standings}
            speedLevel={view.speedLevel}
            elapsedMs={elapsedMs}
            self={null}
            you={you}
            ended={view.ended}
          />
          <OpponentsGrid
            opponents={view.opponents}
            attackFlash={attackFlash}
            reducedMotion={reducedMotion.current}
            cell={SPECTATE_CELL}
            heading="Tonight's tables"
          />
        </div>
      </div>
    );
  }

  // ── Player: your board center, rivals alongside ──────────────────────────
  return (
    <div className="tetris view-enter">
      {view.ended && <ResultBanner standings={view.standings} you={you} />}
      <div className="tetris__layout">
        <Sidebar
          standings={view.standings}
          speedLevel={view.speedLevel}
          elapsedMs={elapsedMs}
          self={self}
          you={you}
          ended={view.ended}
        />

        <section className="tetris__stage">
          <div className="tetris__field">
            <div className="tetris__side">
              <HoldBox hold={self.hold} canHold={self.canHold} />
            </div>

            <div className={`tetris__board${shake ? ' tetris__board--shake' : ''}`}>
              <GarbageMeter incoming={self.incoming} />
              <div className="tetris__board-inner">
                <BoardCanvas
                  ref={boardRef}
                  board={self.board}
                  active={self.active}
                  alive={alive}
                  cell={CELL}
                  reducedMotion={reducedMotion.current}
                />
                {flashKey > 0 && <div key={flashKey} className="tetris-flash" aria-hidden="true" />}
                {!alive && (
                  <div className="tetris__out" aria-hidden="true">
                    <span className="tetris__out-stamp">OUT</span>
                  </div>
                )}
              </div>
            </div>

            <div className="tetris__side">
              <NextQueue next={self.next} />
            </div>
          </div>

          <div className="tetris__underboard">
            <KeysLegend />
            {!alive && !view.ended && (
              <p className="tetris__note">You're out — settle in and watch the rest fall.</p>
            )}
          </div>

          <ControlStrip send={send} enabled={playing} onHardDrop={onHardDrop} />
        </section>

        <OpponentsGrid
          opponents={view.opponents}
          attackFlash={attackFlash}
          reducedMotion={reducedMotion.current}
          cell={MINI_CELL}
          heading="The table"
        />
      </div>
    </div>
  );
}
