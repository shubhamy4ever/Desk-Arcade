import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SMILEY_CONFIG,
  createInitialSmileyState,
  getSmileyAutoAction,
  getSmileyBotAction,
  projectSmiley,
  reduceSmiley,
  type SmileyAction,
  type SmileyConfig,
  type SmileyShuffleState,
} from './logic';

const SHOW_DURATION_MS = 2800;
const FLIP_INTRO_MS = 450;
const SETTLE_AFTER_SHUFFLE_MS = 550;

const LOGICAL_W = 360;
const LOGICAL_H = 260;

interface SlotPoint {
  x: number;
  y: number;
}

function computeSlotPositions(count: number): SlotPoint[] {
  const topCount = Math.ceil(count / 2);
  const botCount = count - topCount;
  const pts: SlotPoint[] = [];
  const makeRow = (n: number, y: number) => {
    const gap = Math.min(82, (LOGICAL_W - 60) / Math.max(1, n));
    const totalW = (n - 1) * gap;
    const startX = (LOGICAL_W - totalW) / 2;
    for (let i = 0; i < n; i++) {
      pts.push({ x: startX + i * gap, y });
    }
  };
  makeRow(topCount, 76);
  if (botCount > 0) makeRow(botCount, 184);
  return pts;
}

const SmileySettings: React.FC<GameSettingsProps<SmileyConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2.5 text-xs">
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Rounds</span>
      <div className="flex gap-1">
        {([3, 5] as const).map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, rounds: r })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.rounds === r ? 'border-violet-400 bg-violet-500/20 text-violet-200' : 'border-slate-700 text-slate-400'
            }`}
          >
            {r} Rounds
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Spin Speed</span>
      <div className="flex gap-1">
        {(['normal', 'turbo', 'insane'] as const).map((sp) => (
          <button
            key={sp}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, speed: sp })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              config.speed === sp ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-400'
            }`}
          >
            {sp}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300 font-semibold">Extra Decoy Shells (+2)</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ ...config, extraShells: !config.extraShells })}
        className={`rounded-lg border px-3 py-1 font-bold cursor-pointer ${
          config.extraShells ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
        }`}
      >
        {config.extraShells ? 'ON' : 'OFF'}
      </button>
    </div>
  </div>
);

const SmileyBoard: React.FC<GameBoardProps<SmileyShuffleState, SmileyAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [swapProgressLabel, setSwapProgressLabel] = useState<string>('');
  const [memorizePct, setMemorizePct] = useState<number>(100);
  const shuffleStartRef = useRef<number>(0);
  const lastTickedSwapRef = useRef<number>(-1);
  const sentStartPickRef = useRef<number>(-1);
  const sentStartShuffleRef = useRef<number>(-1);

  const slots = useMemo(() => computeSlotPositions(view.cupOrder.length), [view.cupOrder.length]);
  const myPicked = view.picks[myPlayerId] !== undefined;
  const myPlayer = view.players.find((p) => p.id === myPlayerId);

  // Host drives memorize countdown -> START_SHUFFLE
  useEffect(() => {
    if (view.phase !== 'show') return;
    const start = performance.now();
    sentStartShuffleRef.current = -1;
    let rafId = 0;
    const tick = () => {
      const elapsed = performance.now() - start;
      setMemorizePct(Math.max(0, 100 - (elapsed / SHOW_DURATION_MS) * 100));
      if (elapsed >= SHOW_DURATION_MS) {
        if (isHost && sentStartShuffleRef.current !== view.round) {
          sentStartShuffleRef.current = view.round;
          dispatch({ type: 'START_SHUFFLE' });
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isHost, view.phase, view.round, dispatch]);

  // Reset shuffle clock whenever shuffle phase begins (on BOTH host and guests!)
  useEffect(() => {
    if (view.phase !== 'shuffle') {
      setSwapProgressLabel('');
      return;
    }
    shuffleStartRef.current = performance.now();
    lastTickedSwapRef.current = -1;
    sentStartPickRef.current = -1;

    const waves = view.swapWaves?.length ? view.swapWaves : view.swaps.map((s) => [s]);
    const totalMs = FLIP_INTRO_MS + waves.length * view.swapDurationMs + SETTLE_AFTER_SHUFFLE_MS;
    const progressId = setInterval(() => {
      const elapsed = performance.now() - shuffleStartRef.current;
      if (elapsed < FLIP_INTRO_MS) {
        setSwapProgressLabel('Shells closing…');
        return;
      }
      const waveIdx = Math.floor((elapsed - FLIP_INTRO_MS) / view.swapDurationMs);
      if (waveIdx < waves.length) {
        const isMulti = waves[waveIdx].length > 1;
        setSwapProgressLabel(
          `Wave ${waveIdx + 1}/${waves.length}${isMulti ? ' · DOUBLE SPIN!' : ''}`
        );
        if (waveIdx !== lastTickedSwapRef.current) {
          lastTickedSwapRef.current = waveIdx;
          playSfx('tap');
        }
      } else {
        setSwapProgressLabel('Locked! Pick now…');
      }
    }, 55);

    let pickTimer: ReturnType<typeof setTimeout> | undefined;
    if (isHost) {
      pickTimer = setTimeout(() => {
        if (sentStartPickRef.current !== view.round) {
          sentStartPickRef.current = view.round;
          dispatch({ type: 'START_PICK' });
        }
      }, totalMs);
    }

    return () => {
      clearInterval(progressId);
      if (pickTimer) clearTimeout(pickTimer);
    };
  }, [isHost, view.phase, view.round, view.swaps.length, view.swapDurationMs, dispatch]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (view.phase !== 'pick' || myPicked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    let bestSlot = -1;
    let bestDist = 42;
    slots.forEach((pt, idx) => {
      const d = Math.hypot(x - pt.x, y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = idx;
      }
    });
    if (bestSlot >= 0) {
      playSfx('cardFlip');
      dispatch({ type: 'PICK', slot: bestSlot });
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      {/* Scoreboard */}
      <div className="flex flex-wrap gap-1.5 justify-center w-full shrink-0">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs font-bold"
            style={{ color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.score}</span>
          </div>
        ))}
      </div>

      {/* Phase Banner + Progress Bar */}
      <div className="w-full shrink-0 rounded-2xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-center space-y-1.5">
        <div className="text-xs font-bold text-violet-100 flex items-center justify-center gap-2">
          <span>Round {view.round}/{view.maxRounds}</span>
          <span>·</span>
          <span>
            {view.phase === 'shuffle' && swapProgressLabel
              ? swapProgressLabel
              : view.lastBanner}
          </span>
        </div>
        {view.phase === 'show' && (
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full w-full origin-left bg-amber-400 rounded-full transition-transform duration-75 ease-linear"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, memorizePct / 100))})` }}
            />
          </div>
        )}
        {view.phase === 'show' && myPlayer && (
          <div className="text-[11px] font-black" style={{ color: myPlayer.color }}>
            TRACK THIS COLOUR: ● {myPlayer.nickname}
          </div>
        )}
      </div>

      {/* 60fps Animated Shell-Game Canvas */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={LOGICAL_W}
          logicalHeight={LOGICAL_H}
          className={`rounded-3xl border border-violet-500/35 bg-[#0D101B] ${
            view.phase === 'pick' && !myPicked ? 'cursor-pointer' : ''
          }`}
          style={{
            width: `min(100cqw, calc(100cqh * ${LOGICAL_W} / ${LOGICAL_H}))`,
            height: `min(100cqh, calc(100cqw * ${LOGICAL_H} / ${LOGICAL_W}))`,
          }}
        onClick={handleCanvasClick}
        onFrame={({ ctx, width, height }) => {
          ctx.clearRect(0, 0, width, height);

          // Subtle table glow
          const bg = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, 220);
          bg.addColorStop(0, '#1B1633');
          bg.addColorStop(1, '#0B0E14');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

          // Draw resting slot pedestals (#1..#N)
          slots.forEach((pt, idx) => {
            ctx.fillStyle = 'rgba(15,23,42,0.7)';
            ctx.beginPath();
            ctx.ellipse(pt.x, pt.y + 26, 26, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#64748B';
            ctx.font = '700 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`#${idx + 1}`, pt.x, pt.y + 40);
          });

          const n = slots.length;
          const R = 27;

          if (view.phase === 'shuffle') {
            const waves = view.swapWaves?.length ? view.swapWaves : view.swaps.map((s) => [s]);
            const elapsed = Math.max(0, performance.now() - shuffleStartRef.current);
            const flipT = Math.min(1, elapsed / FLIP_INTRO_MS);
            const swapElapsed = Math.max(0, elapsed - FLIP_INTRO_MS);
            const completed = Math.min(waves.length, Math.floor(swapElapsed / view.swapDurationMs));
            const localU =
              completed < waves.length
                ? Math.min(1, (swapElapsed - completed * view.swapDurationMs) / view.swapDurationMs)
                : 0;
            const ease = localU * localU * (3 - 2 * localU);
            const activeWave = completed < waves.length ? waves[completed] : [];
            const arcLift = Math.sin(localU * Math.PI);

            // Map every slot involved in this simultaneous wave (supports 1 or 2 disjoint spinning pairs!)
            const swapTarget = new Map<number, { toIdx: number; dir: number; liftScale: number }>();
            activeWave.forEach(([a, b], pairIdx) => {
              const flipDir = pairIdx % 2 === 0 ? 1 : -1;
              swapTarget.set(a, { toIdx: b, dir: -1 * flipDir, liftScale: 1.14 });
              swapTarget.set(b, { toIdx: a, dir: 1 * flipDir, liftScale: 0.94 });
            });

            const drawOrder = Array.from({ length: n }, (_, i) => i).sort((ia, ib) => {
              const aAct = swapTarget.has(ia) ? 1 : 0;
              const bAct = swapTarget.has(ib) ? 1 : 0;
              return aAct - bAct;
            });

            for (const slotIdx of drawOrder) {
              let x = slots[slotIdx].x;
              let y = slots[slotIdx].y;
              let scale = 1;
              let glow = false;

              const move = swapTarget.get(slotIdx);
              if (move) {
                const from = slots[slotIdx];
                const to = slots[move.toIdx];
                const arcH = Math.abs(from.y - to.y) < 20 ? 46 : 28;
                x = from.x + (to.x - from.x) * ease;
                y = from.y + (to.y - from.y) * ease + move.dir * arcH * arcLift;
                scale = 1 + (move.liftScale - 1) * arcLift;
                glow = true;
              }

              // Closing horizontal flip squeeze during intro
              const scaleX = flipT < 1 ? Math.max(0.18, Math.abs(Math.cos(flipT * Math.PI))) : 1;

              ctx.save();
              ctx.translate(x, y);
              ctx.scale(scale * scaleX, scale);
              // Ground shadow
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.beginPath();
              ctx.ellipse(0, R - 2, R * 0.85, 8, 0, 0, Math.PI * 2);
              ctx.fill();
              // Opaque glossy shell dome (zero color leak!)
              const dome = ctx.createRadialGradient(-8, -10, 4, 0, 0, R);
              dome.addColorStop(0, '#475569');
              dome.addColorStop(0.55, '#1E293B');
              dome.addColorStop(1, '#0F172A');
              ctx.fillStyle = dome;
              ctx.beginPath();
              ctx.arc(0, 0, R, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = glow ? '#A78BFA' : '#64748B';
              ctx.lineWidth = glow ? 3 : 2;
              ctx.stroke();
              // Neutral emblem
              ctx.fillStyle = '#CBD5E1';
              ctx.font = '800 18px ui-sans-serif, system-ui';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('?', 0, 1);
              ctx.restore();
            }
            return;
          }

          // 'show' uses initialCupOrder; 'reveal'/'finished' uses final cupOrder; 'pick' is masked
          const visibleOwners =
            view.phase === 'show'
              ? view.initialCupOrder
              : view.phase === 'reveal' || view.phase === 'finished'
                ? view.cupOrder
                : null;

          slots.forEach((pt, idx) => {
            const ownerId = visibleOwners ? visibleOwners[idx] : null;
            const owner = ownerId ? view.players.find((p) => p.id === ownerId) : null;
            const isPickedMine = view.picks[myPlayerId] === idx;
            const hidden = view.phase === 'pick';

            ctx.save();
            ctx.translate(pt.x, pt.y);

            if (hidden) {
              const dome = ctx.createRadialGradient(-8, -10, 4, 0, 0, R);
              dome.addColorStop(0, isPickedMine ? '#22D3EE' : '#475569');
              dome.addColorStop(0.6, isPickedMine ? '#0E7490' : '#1E293B');
              dome.addColorStop(1, '#0F172A');
              ctx.fillStyle = dome;
              ctx.beginPath();
              ctx.arc(0, 0, R, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = isPickedMine ? '#FFFFFF' : '#64748B';
              ctx.lineWidth = isPickedMine ? 3.5 : 2;
              ctx.stroke();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '800 18px ui-sans-serif, system-ui';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(isPickedMine ? '✓' : '?', 0, 1);
            } else {
              ctx.fillStyle = owner ? owner.color : '#334155';
              ctx.beginPath();
              ctx.arc(0, 0, R, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = owner?.id === myPlayerId ? '#FFFFFF' : '#0F172A';
              ctx.lineWidth = owner?.id === myPlayerId ? 3.5 : 2;
              ctx.stroke();
              ctx.font = '26px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(owner ? '😊' : '😶', 0, 2);

              if (owner) {
                ctx.fillStyle = '#F8FAFC';
                ctx.font = '800 9px ui-sans-serif, system-ui';
                ctx.fillText(owner.nickname.slice(0, 8), 0, -R - 8);
              }
            }

            // Show player pick badges during reveal
            if (view.phase === 'reveal' || view.phase === 'finished') {
              const pickers = view.players.filter((p) => view.picks[p.id] === idx);
              pickers.forEach((pk, pi) => {
                const hit = view.cupOrder[idx] === pk.id;
                ctx.fillStyle = hit ? '#10B981' : '#EF4444';
                ctx.beginPath();
                ctx.arc(-14 + pi * 14, -R + 6, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.font = '900 10px ui-sans-serif, system-ui';
                ctx.fillText(hit ? '✓' : '×', -14 + pi * 14, -R + 6.5);
              });
            }

            ctx.restore();
          });
        }}
      />
      </div>

      {/* Quick Numbered Pick Buttons during 'pick' phase (works great on small phones!) */}
      {view.phase === 'pick' && !myPicked && (
        <div className="grid grid-cols-4 gap-1.5 w-full shrink-0">
          {view.cupOrder.map((_, slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                playSfx('cardFlip');
                dispatch({ type: 'PICK', slot });
              }}
              className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 active:scale-95 py-2.5 text-xs font-mono font-black text-white cursor-pointer"
            >
              Shell #{slot + 1}
            </button>
          ))}
        </div>
      )}

      {view.phase === 'reveal' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Shuffle Round →
        </button>
      )}
    </div>
  );
};

export const smileysMemoryPlugin: GamePlugin<
  SmileyShuffleState,
  SmileyShuffleState,
  SmileyAction,
  SmileyConfig
> = {
  id: 'smileys-memory',
  name: 'Smileys',
  tagline: 'Track your coloured smiley through animated shell-swap arcs!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Memorize your coloured smiley before the shells flip closed.',
    'Every round escalates: more shells (up to 10!), MUCH faster speeds, and simultaneous double-pair spinning swaps!',
    'Tap the shell where YOUR smiley landed.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '😊',
  accentColor: '#A855F7',
  defaultConfig: DEFAULT_SMILEY_CONFIG,
  createInitialState: (players, config) => createInitialSmileyState(players, config),
  reduce: (s, a, id) => reduceSmiley(s, a, id),
  projectForPlayer: projectSmiley,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSmileyBotAction,
  getBotMove: (s, id) => getSmileyBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getSmileyAutoAction(s, id),
  getRankings: (s) =>
    [...s.players].sort((a, b) => b.score - a.score).map((p) => p.id),
  renderBoard: SmileyBoard,
  renderSettings: SmileySettings,
};
