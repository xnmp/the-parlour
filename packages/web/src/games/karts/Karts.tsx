import { useEffect, useMemo, useRef, useState } from 'react';
import type { Action, KartView, View } from '@parlour/games/karts/engine.js';
import type { ItemKind } from '@parlour/games/karts/items.js';
import { TRACKS } from '@parlour/games/karts/track.js';
import { fireConfetti } from '../../lib/confetti';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { ITEM_LABEL, ItemIcon } from './ItemIcon';
import { Minimap } from './Minimap';
import { Podium } from './Podium';
import type { Camera, SpriteInstance } from './renderer';
import { KartsRenderer, kartAngleIndex } from './renderer';
import { ClientSim } from './sim';
import { KART_COLORS, buildAtlas } from './sprites';
import { TouchControls } from './TouchControls';
import { useKartsInput } from './useKartsInput';
import './Karts.css';

/** Behind the kart — must exceed the bottom-of-screen ground distance
 * (camH·focal/horizonPx ≈ 209) or your own kart projects off-canvas. */
const CAM_BACK = 275;
const ITEM_KINDS: readonly ItemKind[] = ['mushroom', 'green', 'red', 'banana', 'star', 'lightning'];
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

interface KartsDebug {
  x: number;
  y: number;
  heading: number;
  speed: number;
  nextCp: { x: number; y: number };
  msToGo: number;
  lap: number;
  place: number;
  finished: boolean;
  ended: boolean;
  trackId: string;
}

/**
 * Parlour Karts — a WebGL mode-7 racer. The server is authoritative at 20Hz;
 * your kart runs the same pure physics locally for zero-latency steering
 * (see {@link ClientSim}), rivals interpolate, and the flourishes (drift
 * sparks, skid marks, star aura, boost flames, roulette, podium) layer on a
 * 2D overlay + DOM HUD.
 */
export default function Karts(props: GameUIProps) {
  const view = props.view as View;
  const you = props.you;
  const send = (a: Action): void => props.send(a);
  const track = TRACKS[view.trackId];

  const myKart = useMemo(() => view.karts.find((k) => k.id === you) ?? null, [view.karts, you]);
  const driving = !view.ended && myKart !== null && !myKart.finished;
  const counting = view.msToGo > 0;

  const stageRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<KartsRenderer | null>(null);
  const simRef = useRef<ClientSim | null>(null);
  const viewRef = useRef(view);
  const youRef = useRef(you);
  const camRef = useRef<Camera>({ x: 0, y: 0, yaw: 0, warp: 1 });
  const camInit = useRef(false);
  const spectateRef = useRef(0);
  const wrongWaySince = useRef<number | null>(null);

  const [webglLost, setWebglLost] = useState(false);
  const [shake, setShake] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [wrongWay, setWrongWay] = useState(false);
  const [rouletteFace, setRouletteFace] = useState<ItemKind>('mushroom');
  const [spectateSeat, setSpectateSeat] = useState(0);

  const input = useKartsInput(driving, send);

  // ── Sim lifecycle: one per (track, seat) ─────────────────────────────────
  if (simRef.current === null || viewRef.current.trackId !== view.trackId || youRef.current !== you) {
    simRef.current = new ClientSim(track, you);
    camInit.current = false;
  }
  viewRef.current = view;
  youRef.current = you;

  useEffect(() => {
    simRef.current?.onView(view, performance.now());
    // e2e/debug hook: authoritative pose + next waypoint for a steering bot.
    const mine = view.karts.find((k) => k.id === you);
    if (mine) {
      const cp = track.samples[mine.nextCpIdx]!;
      const dbg: KartsDebug = {
        x: mine.x,
        y: mine.y,
        heading: mine.heading,
        speed: mine.speed,
        nextCp: { x: cp.x, y: cp.y },
        msToGo: view.msToGo,
        lap: mine.lap,
        place: mine.place,
        finished: mine.finished,
        ended: view.ended,
        trackId: view.trackId,
      };
      (window as unknown as { __kartsDebug?: KartsDebug }).__kartsDebug = dbg;
    }
  }, [view, you, track]);

  // ── Item roulette flicker ────────────────────────────────────────────────
  const rolling = myKart !== null && myKart.item !== null && !myKart.itemRevealed;
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setInterval(() => {
      setRouletteFace(ITEM_KINDS[Math.floor(Math.random() * ITEM_KINDS.length)]!);
    }, 85);
    return () => window.clearInterval(timer);
  }, [rolling]);

  // ── Sounds + juice from engine events ────────────────────────────────────
  const onEvent = props.onEvent;
  const shakeTimer = useRef(0);
  useEffect(() => {
    const jolt = (power: number): void => {
      setShake(power);
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(0), 220);
    };
    return onEvent((e) => {
      const me = youRef.current;
      const renderer = rendererRef.current;
      const kartOf = (id: unknown): KartView | undefined =>
        viewRef.current.karts.find((k) => k.id === id);
      switch (e.type) {
        case 'go':
          playSound('chime');
          break;
        case 'itemBox':
          if (e.player === me) playSound('flip');
          break;
        case 'useItem':
          if (e.player === me) playSound('tap');
          break;
        case 'boost':
          if (e.player === me) playSound(e.source === 'drift' && e.tier === 2 ? 'chime' : 'tap');
          break;
        case 'hit': {
          const k = kartOf(e.player);
          if (k && renderer) renderer.spawnParticles(k.x, k.y, renderer.atlas.spark[2]!, 10, 160, 16);
          if (e.player === me) {
            playSound('womp');
            jolt(2);
          } else {
            playSound('tap');
          }
          break;
        }
        case 'bonk':
          if (e.player === me) {
            playSound('clunk');
            jolt(1);
          }
          break;
        case 'shellBlocked':
          if (e.player === me) playSound('clunk');
          break;
        case 'star':
          playSound(e.player === me ? 'fanfare' : 'dread');
          break;
        case 'lightning':
          playSound(e.player === me ? 'chime' : 'dread');
          if (e.player !== me) jolt(1);
          break;
        case 'lap':
          if (e.player === me) {
            playSound(e.final ? 'dread' : 'chime');
            setBanner(e.final ? 'FINAL LAP' : `Lap ${String(e.lap)}`);
            window.setTimeout(() => setBanner(null), 2200);
          }
          break;
        case 'finish':
          if (e.player === me) {
            playSound(e.place === 1 ? 'fanfare' : 'settle');
            if (e.place === 1) fireConfetti(120);
            setBanner(null);
          }
          break;
      }
    });
  }, [onEvent]);
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);

  // ── Render loop ──────────────────────────────────────────────────────────
  useEffect(() => {
    const glCanvas = glRef.current;
    const overlay = overlayRef.current;
    const stage = stageRef.current;
    if (!glCanvas || !overlay || !stage) return;
    let renderer: KartsRenderer;
    try {
      renderer = new KartsRenderer(glCanvas, buildAtlas());
    } catch {
      setWebglLost(true);
      return;
    }
    rendererRef.current = renderer;

    let raf = 0;
    let last = performance.now();
    const wheelPhase = { t: 0 };

    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(50, now - last);
      last = now;
      const v = viewRef.current;
      const sim = simRef.current;
      if (!v || !sim) return;
      const trk = TRACKS[v.trackId];
      renderer.setTrack(trk);

      // Size to the stage (cap DPR for fill-rate).
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.floor(stage.clientWidth * dpr);
      const h = Math.floor(stage.clientHeight * dpr);
      if (w === 0 || h === 0) return;
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
        overlay.width = w;
        overlay.height = h;
      }

      // Advance own prediction.
      sim.stepSelf(input.inputRef.current, dt);

      // Camera target: you, or the spectate pick, or the leader.
      const me = youRef.current;
      let pose = me ? sim.selfPose() : null;
      let focusKart: KartView | undefined = me ? v.karts.find((k) => k.id === me) : undefined;
      if (!pose || !focusKart) {
        const sorted = [...v.karts].sort((a, b) => a.place - b.place);
        focusKart = sorted[spectateRef.current % Math.max(1, sorted.length)];
        if (!focusKart) return;
        const p = sim.kartPose(focusKart.id, now);
        pose = p
          ? { ...p, body: null as never }
          : { x: focusKart.x, y: focusKart.y, heading: focusKart.heading, speed: focusKart.speed, body: null as never };
      }

      const cam = camRef.current;
      if (!camInit.current) {
        cam.yaw = pose.heading;
        camInit.current = true;
      }
      const lean = focusKart.driftDir * 0.16;
      const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
      const pull = 1 - Math.exp(-5.5 * (dt / 1000));
      cam.yaw = cam.yaw + wrap(pose.heading + lean - cam.yaw) * pull;
      const boosting = focusKart.boostMs > 0 || focusKart.starMs > 0;
      cam.warp += ((boosting ? 1.13 : 1) - cam.warp) * pull;
      cam.x = pose.x - Math.cos(cam.yaw) * CAM_BACK;
      cam.y = pose.y - Math.sin(cam.yaw) * CAM_BACK;

      renderer.renderGround(w, h, cam, trk, now);

      // ── Assemble billboards ────────────────────────────────────────────
      const sprites: SpriteInstance[] = [];
      for (const d of renderer.decor) sprites.push({ ...d });

      const boxFrame = Math.floor(now / 90) % renderer.atlas.itemBox.length;
      trk.itemBoxes.forEach((b, i) => {
        if (!v.boxes[i]) return;
        sprites.push({
          x: b.x,
          y: b.y,
          sprite: renderer.atlas.itemBox[boxFrame]!,
          size: 46,
          lift: 20 + Math.sin(now / 300 + i) * 5,
        });
      });
      for (const b of v.bananas) {
        sprites.push({ x: b.x, y: b.y, sprite: renderer.atlas.banana, size: 34 });
      }
      for (const sh of sim.shellPoses(now)) {
        sprites.push({
          x: sh.x,
          y: sh.y,
          sprite: sh.kind === 'green' ? renderer.atlas.shellGreen : renderer.atlas.shellRed,
          size: 34,
        });
      }

      wheelPhase.t += dt * (Math.abs(pose.speed) / 400);
      for (const k of v.karts) {
        const isMe = k.id === me;
        const kp = isMe ? pose : (sim.kartPose(k.id, now) ?? k);
        const spinning = k.spinMs > 0;
        const dispHeading = spinning ? kp.heading + now * 0.02 : kp.heading;
        const angle = kartAngleIndex(dispHeading, cam.yaw);
        const colors = renderer.atlas.kart[k.seat % KART_COLORS.length]!;
        const scale = k.shrinkMs > 0 ? 0.72 : 1;
        const bounce = Math.abs(Math.sin(wheelPhase.t / 60)) * (isMe && Math.abs(pose.speed) > 40 ? 2.4 : 0);

        if (k.boostMs > 0) {
          const back = { x: kp.x - Math.cos(kp.heading) * 20, y: kp.y - Math.sin(kp.heading) * 20 };
          sprites.push({
            x: back.x,
            y: back.y,
            sprite: renderer.atlas.flame[Math.floor(now / 60) % 3]!,
            size: 34 * scale,
            alpha: 0.95,
          });
        }
        sprites.push({
          x: kp.x,
          y: kp.y,
          sprite: colors[angle]!,
          size: 70 * scale,
          lift: bounce,
          glow: k.starMs > 0 ? renderer.atlas.glow[Math.floor(now / 60) % 12] : undefined,
          glowSize: 120,
        });

        // Skids + sparks while drifting; dust offroad.
        if (k.driftDir !== 0 || spinning) {
          const rear = { x: kp.x - Math.cos(kp.heading) * 12, y: kp.y - Math.sin(kp.heading) * 12 };
          renderer.addSkid(k.id, rear.x, rear.y);
          if (k.driftDir !== 0 && Math.random() < 0.75) {
            const tierSpark = k.driftTier === 2 ? 1 : k.driftTier === 1 ? 0 : 2;
            renderer.spawnParticles(rear.x, rear.y, renderer.atlas.spark[tierSpark]!, 1, 70, 11);
          }
        } else if (k.offroad && Math.abs(kp.speed) > 90 && Math.random() < 0.4) {
          renderer.spawnParticles(kp.x, kp.y, renderer.atlas.spark[2]!, 1, 50, 9);
        }
      }

      const ctx = overlay.getContext('2d');
      if (ctx) renderer.renderOverlay(ctx, w, h, cam, sprites, dt);

      // Wrong-way detection (self only, sustained).
      const mine = me ? v.karts.find((k) => k.id === me) : undefined;
      const amDriving = !v.ended && mine !== undefined && !mine.finished && v.msToGo <= 0;
      if (amDriving && pose.body) {
        const s = trk.samples[pose.body.trackIdx]!;
        const along = Math.cos(pose.heading) * s.dx + Math.sin(pose.heading) * s.dy;
        if (along < -0.25 && Math.abs(pose.speed) > 60) {
          wrongWaySince.current ??= now;
        } else {
          wrongWaySince.current = null;
        }
        const isWrong = wrongWaySince.current !== null && now - wrongWaySince.current > 1200;
        setWrongWay((prev) => (prev === isWrong ? prev : isWrong));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs carry live state; loop mounts once
  }, []);

  // ── HUD derivations ──────────────────────────────────────────────────────
  const countdownStep = counting ? Math.min(3, Math.ceil((view.msToGo - 400) / 1000)) : 0;
  const raceClock = (() => {
    const ms = myKart?.finished && myKart.finishMs !== null ? myKart.finishMs : view.raceMs;
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${m}:${String(s).padStart(2, '0')}`;
  })();
  const standings = [...view.karts].sort((a, b) => a.place - b.place);
  const spectating = you === null || (myKart?.finished === true && !view.ended);

  return (
    <div className="karts view-enter">
      <div
        ref={stageRef}
        className={`karts__stage${shake ? ` karts__stage--shake${shake}` : ''}`}
        data-testid="karts-stage"
        data-track={view.trackId}
      >
        {webglLost ? (
          <div className="karts__nogl">
            <p>
              This table needs WebGL for its trackside view — your browser said no. The race carries
              on without you rendering it.
            </p>
          </div>
        ) : (
          <>
            <canvas ref={glRef} className="karts__gl" aria-hidden="true" />
            <canvas ref={overlayRef} className="karts__overlay" aria-hidden="true" />
          </>
        )}

        {/* Track name + standings, top-left */}
        <div className="karts__topleft">
          <p className="karts__trackname">{track.name}</p>
          {myKart && (
            <div
              className={`karts__item${rolling ? ' karts__item--rolling' : ''}`}
              data-testid="karts-item-slot"
              title={myKart.item && myKart.itemRevealed ? ITEM_LABEL[myKart.item] : undefined}
            >
              {myKart.item ? (
                <ItemIcon item={rolling ? rouletteFace : myKart.item} size={40} />
              ) : (
                <span className="karts__item-empty" aria-hidden="true" />
              )}
            </div>
          )}
          <ol className="karts__standings" data-testid="karts-standings">
            {standings.map((k) => (
              <li key={k.id} className={k.id === you ? 'karts__standing--you' : undefined}>
                <span className="karts__standing-place">{k.place}</span>
                <span
                  className="karts__standing-dot"
                  style={{ background: KART_COLORS[k.seat % KART_COLORS.length]!.body }}
                />
                <span className="karts__standing-name">
                  {k.name}
                  {k.finished ? (k.dnf ? ' · DNF' : ' ·🏁') : ''}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="karts__topright">
          <Minimap track={track} view={view} you={you} />
        </div>

        {/* Bottom HUD */}
        {myKart && (
          <div className="karts__place" data-testid="karts-place">
            <span className="karts__place-big">{ORDINAL[(myKart.place || 1) - 1]}</span>
          </div>
        )}
        <div className="karts__lap" data-testid="karts-lap">
          {myKart ? `LAP ${myKart.lap}/${view.laps}` : `${view.laps} laps`}
          <span className="karts__clock">{raceClock}</span>
        </div>

        {/* Center overlays */}
        {counting && (
          <div className="karts__countdown" data-testid="karts-countdown" aria-live="polite">
            <div className="karts__lights">
              {[3, 2, 1].map((n) => (
                <span
                  key={n}
                  className={`karts__light${countdownStep <= n ? ' karts__light--on' : ''}${
                    countdownStep === n ? ' karts__light--now' : ''
                  }`}
                />
              ))}
            </div>
            <p className="karts__count-num">{countdownStep > 0 ? countdownStep : ''}</p>
            <p className="karts__count-hint">Hold ↑ at GO for a rocket start</p>
          </div>
        )}
        {!counting && view.raceMs < 1400 && !view.ended && (
          <p className="karts__go" aria-hidden="true">
            GO!
          </p>
        )}
        {banner && !view.ended && (
          <p className="karts__banner" data-testid="karts-banner">
            {banner}
          </p>
        )}
        {wrongWay && !view.ended && driving && (
          <p className="karts__wrongway" data-testid="karts-wrongway">
            ⟲ Wrong way!
          </p>
        )}
        {myKart?.finished && !view.ended && (
          <p className="karts__banner karts__banner--soft" data-testid="karts-finished-note">
            {myKart.dnf ? 'Swept up by the broom wagon' : `You finished ${ORDINAL[myKart.place - 1]}!`} —
            waiting on the stragglers…
          </p>
        )}
        {spectating && !view.ended && you === null && (
          <button
            type="button"
            className="karts__spectate"
            data-testid="karts-spectate-note"
            onClick={() => {
              spectateRef.current += 1;
              setSpectateSeat((n) => n + 1);
            }}
          >
            On the bench — watching {standings[spectateRef.current % Math.max(1, standings.length)]?.name ?? '…'}
            <span className="karts__spectate-hint"> (tap to switch)</span>
          </button>
        )}
        {view.ended && <Podium view={view} you={you} />}

        {myKart && <TouchControls api={input} enabled={driving} />}
      </div>

      {myKart && (
        <p className="karts__keys" aria-hidden="true">
          <kbd>↑</kbd> gas · <kbd>↓</kbd> brake · <kbd>←</kbd>
          <kbd>→</kbd> steer · <kbd>space</kbd> drift (hold for sparks) · <kbd>x</kbd> item
        </p>
      )}
      {/* spectateSeat state exists to re-render the watching label */}
      <span hidden>{spectateSeat}</span>
    </div>
  );
}
