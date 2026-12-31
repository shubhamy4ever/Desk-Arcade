import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { SplitCornerTouchPad } from '../../components/SplitCornerTouchPad';
import { ArcadeCanvas, ParticleSystem, ScreenShakeController } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SUSHI_CONFIG,
  SUSHI_BLOCK_W,
  createInitialSushiState,
  getSushiBotAction,
  projectSushiStack,
  reduceSushiStack,
  type SushiKind,
  type SushiStackAction,
  type SushiStackConfig,
  type SushiStackState,
} from './logic';

const SUSHI_ART: Record<SushiKind, { base: string; top: string; stripe: string }> = {
  salmon: { base: '#F8FAFC', top: '#FB923C', stripe: '#FED7AA' },
  tuna: { base: '#F8FAFC', top: '#E11D48', stripe: '#FDA4AF' },
  maki: { base: '#0F172A', top: '#34D399', stripe: '#FB7185' },
  tamago: { base: '#F8FAFC', top: '#FACC15', stripe: '#0F172A' },
};

const SushiSettings: React.FC<GameSettingsProps<SushiStackConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Mode</span>
    <div className="flex gap-1">
      {([
        { id: 'timer-45', label: '45s Timer' },
        { id: 'race-15', label: 'First to 15' },
      ] as const).map((m) => (
        <button
          key={m.id}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ mode: m.id })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.mode === m.id
              ? 'border-rose-400 bg-rose-500/20 text-rose-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  </div>
);

function drawSushiBlock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  kind: SushiKind,
  perfect: boolean
) {
  const art = SUSHI_ART[kind];
  if (kind === 'maki') {
    ctx.fillStyle = art.base;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - w * 0.38, y + 2, w * 0.76, h - 4);
    ctx.fillStyle = art.top;
    ctx.fillRect(cx - 10, y + 4, 8, h - 8);
    ctx.fillStyle = art.stripe;
    ctx.fillRect(cx + 2, y + 4, 8, h - 8);
  } else {
    ctx.fillStyle = art.base;
    ctx.beginPath();
    ctx.roundRect(cx - w * 0.45, y + h * 0.42, w * 0.9, h * 0.58, 4);
    ctx.fill();
    ctx.fillStyle = art.top;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y, w, h * 0.56, 5);
    ctx.fill();
    ctx.strokeStyle = art.stripe;
    ctx.lineWidth = kind === 'tamago' ? 3 : 1.5;
    if (kind === 'tamago') {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + h);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.3, y + 3);
      ctx.lineTo(cx + w * 0.3, y + 3);
      ctx.stroke();
    }
  }
  if (perfect) {
    ctx.strokeStyle = 'rgba(250,204,21,0.9)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - w / 2, y, w, h);
  }
}

const SushiBoard: React.FC<GameBoardProps<SushiStackState, SushiStackAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(160, 18));
  const shakeRef = useRef(new ScreenShakeController());
  const lastEventSeqRef = useRef<number>(0);
  const cameraYRef = useRef<number>(0);
  const smoothCraneRef = useRef<Record<string, number>>({});

  // 30 Hz authoritative host simulation loop
  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'TICK_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    const ev = view.lastEvent;
    if (!ev || ev.seq === lastEventSeqRef.current) return;
    lastEventSeqRef.current = ev.seq;
    const laneIdx = view.lanes.findIndex((l) => l.id === ev.playerId);
    const laneW = 420 / Math.max(1, view.lanes.length);
    const px = laneIdx * laneW + laneW / 2;
    if (ev.kind === 'perfect') {
      playSfx('score');
      particlesRef.current.burstSparks(px, 165, '#FACC15', 14, 160);
      particlesRef.current.spawnText(px, 145, 'PERFECT!', '#FACC15', 1.0);
    } else if (ev.kind === 'miss') {
      playSfx('hit');
      shakeRef.current.kick(8);
      particlesRef.current.burstDust(px, 185, '#FB7185', 10);
      particlesRef.current.spawnText(px, 155, 'MISS!', '#FB7185', 0.95);
    } else {
      playSfx('cardPlace');
    }
  }, [view.lastEvent, view.lanes]);

  const handleDrop = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'DROP' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleDrop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDrop]);

  const timeLeftSec = Math.max(0, Math.ceil((view.timeLimitMs - view.simTimeMs) / 1000));
  const tallest = Math.max(1, ...view.lanes.map((l) => l.stack.length));
  const localPassView = view.lanes.length <= 4 && !isHost ? false : false;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-2xl mx-auto overflow-hidden">
      {/* Compact Header Strip */}
      <div className="w-full shrink-0 flex items-center justify-between gap-2 text-xs font-bold">
        <span className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-amber-200 font-mono">
          {view.config.mode === 'timer-45' ? `⏱ ${timeLeftSec}s` : `🎯 ${tallest}/${view.targetHeight}`}
        </span>
        <span className="text-slate-300 truncate text-center">
          {view.lastEvent?.text ?? 'Tap DROP when bamboo claw aligns!'}
        </span>
      </div>

      {/* HiDPI Multi-Lane Sushi Canvas */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={420}
          logicalHeight={290}
          className="rounded-3xl border border-amber-500/35 bg-[#120E0B]"
          style={{
            width: 'min(100cqw, calc(100cqh * 420 / 290))',
            height: 'min(100cqh, calc(100cqw * 290 / 420))',
          }}
        onClick={handleDrop}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          const n = view.lanes.length;
          const rulerW = 24;
          const playW = width - rulerW;
          const laneW = playW / n;
          const pieceH = 14;
          const targetCam = Math.max(0, (tallest - 9) * pieceH);
          cameraYRef.current += (targetCam - cameraYRef.current) * Math.min(1, dt * 6);

          ctx.clearRect(0, 0, width, height);
          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          // Warm wooden sushi bar background
          const bg = ctx.createLinearGradient(0, 0, 0, height);
          bg.addColorStop(0, '#1D140E');
          bg.addColorStop(1, '#0B0E14');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

          // Vertical Height Ruler
          ctx.fillStyle = 'rgba(15,23,42,0.75)';
          ctx.fillRect(playW, 0, rulerW, height);
          ctx.font = '700 8px ui-monospace, monospace';
          ctx.fillStyle = '#94A3B8';
          ctx.textAlign = 'center';
          for (let hMark = 0; hMark <= 24; hMark += 3) {
            const ry = height - 34 + cameraYRef.current - hMark * pieceH;
            if (ry < 10 || ry > height - 20) continue;
            ctx.fillText(String(hMark), playW + rulerW / 2, ry + 3);
            ctx.strokeStyle = 'rgba(148,163,184,0.12)';
            ctx.beginPath();
            ctx.moveTo(0, ry);
            ctx.lineTo(playW, ry);
            ctx.stroke();
          }

          // Render parallel player lanes
          view.lanes.forEach((lane, idx) => {
            const lx = idx * laneW;
            const cx = lx + laneW / 2;
            const baseY = height - 34 + cameraYRef.current;

            if (idx > 0) {
              ctx.strokeStyle = 'rgba(148,163,184,0.18)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(lx, 0);
              ctx.lineTo(lx, height);
              ctx.stroke();
            }

            // Wooden plate + player accent bar
            ctx.fillStyle = lane.color;
            ctx.fillRect(lx + 6, height - 18, laneW - 12, 12);
            ctx.fillStyle = '#E2E8F0';
            ctx.beginPath();
            ctx.roundRect(cx - laneW * 0.36, baseY, laneW * 0.72, 8, 4);
            ctx.fill();

            // Tower with visible lean/wobble rotation around plate center
            const sway = Math.sin(elapsed * 3.2 + idx) * Math.abs(lane.lean) * 0.0012;
            const leanRad = lane.lean * 0.002 + sway;
            ctx.save();
            ctx.translate(cx, baseY);
            ctx.rotate(leanRad);
            lane.stack.forEach((piece, pIdx) => {
              const py = -(pIdx + 1) * pieceH;
              if (baseY + py < -20) return;
              drawSushiBlock(ctx, piece.offset, py, Math.min(SUSHI_BLOCK_W, laneW * 0.56), pieceH - 1, piece.kind, piece.perfect);
            });
            ctx.restore();

            // Falling tumbled sushi pieces
            for (const f of lane.falling) {
              ctx.save();
              ctx.translate(cx + f.x, baseY + f.y);
              ctx.rotate(f.rot);
              ctx.globalAlpha = Math.max(0, 1 - f.age / 1.15);
              drawSushiBlock(ctx, 0, -7, Math.min(f.width, laneW * 0.5), pieceH - 2, f.kind, false);
              ctx.restore();
            }

            // Bamboo claw/crane swinging above stack
            if (!lane.eliminated && !view.winnerId) {
              const prev = smoothCraneRef.current[lane.id] ?? lane.craneX;
              const nextC = prev + (lane.craneX - prev) * Math.min(1, dt * 18);
              smoothCraneRef.current[lane.id] = nextC;
              const crX = cx + nextC * (laneW * 0.34);
              const crY = 34;
              ctx.strokeStyle = '#D6A468';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(crX, 0);
              ctx.lineTo(crX, crY - 4);
              ctx.stroke();
              const nextKind = (['salmon', 'tuna', 'maki', 'tamago'] as SushiKind[])[lane.stack.length % 4];
              drawSushiBlock(ctx, crX, crY, Math.min(SUSHI_BLOCK_W, laneW * 0.52), pieceH - 1, nextKind, false);
            }

            // Lane label
            ctx.fillStyle = '#0B0E14';
            ctx.font = '800 9px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.fillText(
              `${lane.stack.length} · ${'♥'.repeat(Math.max(0, lane.lives))}`,
              cx,
              height - 9
            );
          });

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
          ctx.restore();
        }}
      />
      </div>

      {localPassView ? (
        <SplitCornerTouchPad
          players={view.lanes.map((l) => ({
            playerId: l.id,
            nickname: l.nickname,
            color: l.color,
            emoji: l.emoji,
          }))}
          buttonLabel="DROP"
          onPress={() => handleDrop()}
          className="w-full shrink-0"
        />
      ) : (
        <button
          type="button"
          disabled={Boolean(view.winnerId) || view.lanes.find((l) => l.id === myPlayerId)?.eliminated}
          onClick={handleDrop}
          className="w-full shrink-0 rounded-2xl bg-rose-500 hover:bg-rose-400 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500 py-4 text-base font-black text-white shadow-[0_0_24px_rgba(244,63,94,0.3)] transition cursor-pointer"
        >
          🍣 DROP SUSHI <kbd className="hidden sm:inline ml-2 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
        </button>
      )}
    </div>
  );
};

export const sushiStackPlugin: GamePlugin<
  SushiStackState,
  SushiStackState,
  SushiStackAction,
  SushiStackConfig
> = {
  id: 'sushi-stack',
  name: 'Sushi',
  tagline: 'Parallel bamboo claw lanes — stack sushi perfectly without tipping!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap DROP (or Space) when the swinging bamboo claw aligns over your stack.',
    'Perfect drops (≤12% offset) snap golden & stabilize lean; off-center drops add wobble!',
    'Missing costs a life (3 lives). Tallest tower at 45s (or first to 15) wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🍣',
  accentColor: '#FB7185',
  defaultConfig: DEFAULT_SUSHI_CONFIG,
  createInitialState: createInitialSushiState,
  reduce: (s, a, id) => reduceSushiStack(s, a, id),
  projectForPlayer: projectSushiStack,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSushiBotAction,
  getBotMove: (s, id) => getSushiBotAction(s, id, 'normal'),
  renderBoard: SushiBoard,
  renderSettings: SushiSettings,
};
