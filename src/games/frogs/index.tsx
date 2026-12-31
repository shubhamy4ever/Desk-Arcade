import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialFrogsState,
  getFrogsBotAction,
  projectFrogs,
  reduceFrogs,
  type FrogPondAction,
  type FrogPondState,
} from './logic';

const FrogsBoard: React.FC<GameBoardProps<FrogPondState, FrogPondAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const aimAngleRef = useRef(0);
  const powerRef = useRef(0.65);
  const particlesRef = useRef(new ParticleSystem(110, 10));
  const lastSeqRef = useRef(view.seq);
  const me = view.players.find((p) => p.id === myPlayerId) || view.players[0];

  useEffect(() => {
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastSplash) {
        playSfx('bounce');
        particlesRef.current.spawnRipple(me?.x ?? 160, me?.y ?? 140, '#38BDF8', 56);
      } else {
        playSfx('score');
        particlesRef.current.burstSparks(me?.x ?? 160, me?.y ?? 140, '#4ADE80', 10, 110);
      }
    }
  }, [view.seq, view.lastSplash, me?.x, me?.y]);

  const handleJump = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'JUMP', angle: aimAngleRef.current, power: powerRef.current });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleJump();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleJump]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2 py-1 text-center bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">
              {p.score}/{view.targetScore}
            </div>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-center text-xs font-bold text-emerald-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={280}
        className="w-full rounded-3xl border border-teal-500/40 bg-[#06323F]"
        style={{ aspectRatio: '320 / 280' }}
        onClick={handleJump}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          aimAngleRef.current = (elapsed * 2.1) % (Math.PI * 2);
          powerRef.current = 0.55 + Math.sin(elapsed * 3.0) * 0.3;

          ctx.clearRect(0, 0, width, height);
          const bg = ctx.createRadialGradient(160, 140, 20, 160, 140, 180);
          bg.addColorStop(0, '#0E7490');
          bg.addColorStop(1, '#082F49');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

          // Lily Pads
          for (const pad of view.pads) {
            ctx.fillStyle = '#16A34A';
            ctx.beginPath();
            ctx.arc(pad.x, pad.y, pad.r, 0.25, Math.PI * 2 - 0.25);
            ctx.lineTo(pad.x, pad.y);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#4ADE80';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (pad.hasFly) {
              ctx.font = '18px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('🪰', pad.x + Math.sin(elapsed * 5 + pad.id) * 6, pad.y - 6);
            }
          }

          // Sweeping aim arrow for my frog
          if (me && !view.winnerId) {
            const distJump = 45 + powerRef.current * 95;
            const tx = me.x + Math.cos(aimAngleRef.current) * distJump;
            const ty = me.y + Math.sin(aimAngleRef.current) * distJump;
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(me.x, me.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(250,204,21,0.5)';
            ctx.beginPath();
            ctx.arc(tx, ty, 7, 0, Math.PI * 2);
            ctx.fill();
          }

          // Frogs
          for (const p of view.players) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '18px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🐸', p.x, p.y);
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleJump}
        className="w-full rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] cursor-pointer"
      >
        🐸 LEAP! <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const frogsPlugin: GamePlugin<
  FrogPondState,
  FrogPondState,
  FrogPondAction,
  Record<string, never>
> = {
  id: 'frogs',
  name: 'Frog Pond',
  tagline: 'Leap across lily pads, catch glowing flies & bump rivals into the pond!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Your jump arrow sweeps automatically around the lily pads.',
    'Tap LEAP (or Space) to land on pads (+1), catch flies (+2 bonus), or knock rival frogs off!',
    'First to 10 points wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐸',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialFrogsState(players),
  reduce: (s, a, id) => reduceFrogs(s, a, id),
  projectForPlayer: projectFrogs,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getFrogsBotAction,
  getBotMove: (s, id) => getFrogsBotAction(s, id, 'normal'),
  renderBoard: FrogsBoard,
};

