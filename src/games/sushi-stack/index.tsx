import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem, ScreenShakeController } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SUSHI_CONFIG,
  createInitialSushiState,
  getSushiBotAction,
  projectSushiStack,
  reduceSushiStack,
  type SushiPiece,
  type SushiStackAction,
  type SushiStackConfig,
  type SushiStackState,
} from './logic';

const SUSHI_COLORS: Record<SushiPiece['kind'], { top: string; base: string }> = {
  nigiri: { top: '#FB7185', base: '#F8FAFC' },
  salmon: { top: '#FB923C', base: '#F8FAFC' },
  maki: { top: '#1E293B', base: '#34D399' },
  tamago: { top: '#FACC15', base: '#F8FAFC' },
};

const SushiSettings: React.FC<GameSettingsProps<SushiStackConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Target Tower Height</span>
    <div className="flex gap-1">
      {([8, 12, 16] as const).map((h) => (
        <button
          key={h}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ targetHeight: h })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.targetHeight === h
              ? 'border-rose-400 bg-rose-500/20 text-rose-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {h} pcs
        </button>
      ))}
    </div>
  </div>
);

const SushiBoard: React.FC<GameBoardProps<SushiStackState, SushiStackAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const clawOffsetRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem(140, 14));
  const shakeRef = useRef(new ScreenShakeController());
  const lastSeqRef = useRef(view.seq);
  const me = view.players.find((p) => p.id === myPlayerId) || view.players[0];

  useEffect(() => {
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastPerfect) {
        playSfx('score');
        particlesRef.current.burstSparks(180, 120, '#FACC15', 18, 180);
        particlesRef.current.spawnText(180, 90, 'PERFECT!', '#FACC15', 1.15);
      } else if (view.lastResult?.includes('missed') || view.lastResult?.includes('toppled')) {
        playSfx('hit');
        shakeRef.current.kick(9);
        particlesRef.current.spawnText(180, 95, 'MISS!', '#FB7185', 1.0);
      } else {
        playSfx('cardPlace');
      }
    }
  }, [view.seq, view.lastPerfect, view.lastResult]);

  const handleDrop = useCallback(() => {
    if (view.phase === 'finished' || !me || me.eliminated) return;
    dispatch({ type: 'DROP', clawOffset: clawOffsetRef.current });
  }, [view.phase, me, dispatch]);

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

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      {/* Live Score Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2 py-1.5 text-center bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">
              {p.stack.length}/{view.config.targetHeight} · {'❤️'.repeat(Math.max(0, p.lives))}
            </div>
          </div>
        ))}
      </div>

      {/* Priority Banner */}
      <div className="w-full rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-center text-xs font-bold text-amber-100">
        {view.lastResult}
      </div>

      {/* HiDPI Swaying Claw & Tower Canvas */}
      <ArcadeCanvas
        logicalWidth={360}
        logicalHeight={280}
        className="w-full rounded-3xl border border-slate-700/80 bg-[#0F141D]"
        style={{ aspectRatio: '360 / 280' }}
        onClick={handleDrop}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          const speed = 1.8 + (me?.stack.length ?? 0) * 0.12;
          clawOffsetRef.current = Math.sin(elapsed * speed) * 78;

          ctx.clearRect(0, 0, width, height);
          const bg = ctx.createLinearGradient(0, 0, 0, height);
          bg.addColorStop(0, '#111827');
          bg.addColorStop(1, '#0B0E14');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          // Center guide line
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = 'rgba(148,163,184,0.22)';
          ctx.beginPath();
          ctx.moveTo(width / 2, 20);
          ctx.lineTo(width / 2, height - 24);
          ctx.stroke();
          ctx.setLineDash([]);

          // Plate
          ctx.fillStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.roundRect(70, height - 26, 220, 12, 6);
          ctx.fill();

          // Render player tower (scroll down smoothly as tower rises)
          if (me) {
            const pieceH = 18;
            const visible = me.stack.slice(-9);
            visible.forEach((piece, idx) => {
              const y = height - 26 - (idx + 1) * pieceH;
              const x = width / 2 + piece.offset - piece.width / 2;
              const palette = SUSHI_COLORS[piece.kind];
              ctx.fillStyle = palette.base;
              ctx.beginPath();
              ctx.roundRect(x, y + 6, piece.width, pieceH - 6, 4);
              ctx.fill();
              ctx.fillStyle = palette.top;
              ctx.beginPath();
              ctx.roundRect(x - 2, y + 1, piece.width + 4, 8, 4);
              ctx.fill();
              if (piece.perfect) {
                ctx.strokeStyle = 'rgba(250,204,21,0.75)';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(x, y + 2, piece.width, pieceH - 3);
              }
            });

            // Swaying claw & next sushi piece
            if (view.phase === 'playing' && !me.eliminated) {
              const cx = width / 2 + clawOffsetRef.current;
              const cy = 46;
              ctx.strokeStyle = '#64748B';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(cx, 0);
              ctx.lineTo(cx, cy - 8);
              ctx.stroke();

              const nextW = me.currentWidth;
              ctx.fillStyle = '#F8FAFC';
              ctx.beginPath();
              ctx.roundRect(cx - nextW / 2, cy, nextW, 12, 4);
              ctx.fill();
              ctx.fillStyle = '#FB923C';
              ctx.beginPath();
              ctx.roundRect(cx - nextW / 2 - 2, cy - 4, nextW + 4, 8, 4);
              ctx.fill();
            }
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
          ctx.restore();
        }}
      />

      <button
        type="button"
        disabled={view.phase === 'finished' || !me || me.eliminated}
        onClick={handleDrop}
        className="w-full rounded-2xl bg-rose-500 hover:bg-rose-400 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500 py-4 text-base font-black text-white shadow-[0_0_24px_rgba(244,63,94,0.3)] transition cursor-pointer"
      >
        🍣 DROP SUSHI <kbd className="hidden sm:inline ml-2 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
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
  name: 'Sushi Stack',
  tagline: 'Drop swaying sushi with pixel-perfect timing to build the tallest tower!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap DROP (or Space) when the swaying sushi aligns over your tower.',
    'Near-center drops score PERFECT! and widen your tower; off-center trims it.',
    'Missing costs a life (3 lives). First to target height or last standing wins!',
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

