import React, { useEffect, useRef, useState } from 'react';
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
  isHost,
  dispatch,
}) => {
  const aimAngleRef = useRef(0);
  const [holding, setHolding] = useState(false);
  const holdStartRef = useRef<number>(0);
  const particlesRef = useRef(new ParticleSystem(110, 10));
  const lastSeqRef = useRef(0);
  const me = view.players.find((p) => p.id === myPlayerId) || view.players[0];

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
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastSplash) {
        playSfx('bounce');
        particlesRef.current.spawnRipple(me?.x ?? 160, me?.y ?? 140, '#38BDF8', 56);
      }
    }
  }, [view.seq, view.lastSplash, me?.x, me?.y]);

  const startHold = () => {
    if (view.winnerId) return;
    setHolding(true);
    holdStartRef.current = performance.now();
  };

  const releaseLeap = () => {
    if (!holding) return;
    setHolding(false);
    const heldMs = performance.now() - holdStartRef.current;
    const power = Math.max(0.3, Math.min(1, 0.3 + heldMs / 950));
    playSfx('score');
    dispatch({ type: 'JUMP', angle: aimAngleRef.current, power });
  };

  const secsLeft = Math.max(0, Math.ceil((view.timeLimitMs - view.simTimeMs) / 1000));
  const dunked = Boolean(me && view.simTimeMs < me.dunkUntilMs);

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="w-full flex items-center justify-between text-xs font-bold">
        <span className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-emerald-200 font-mono">
          ⏱ {secsLeft}s
        </span>
        <div className="flex gap-2">
          {view.players.map((p) => (
            <span key={p.id} className="font-mono font-bold" style={{ color: p.color }}>
              {p.emoji}{p.score}
            </span>
          ))}
        </div>
      </div>

      <div className="w-full text-center text-xs font-bold text-emerald-100 truncate">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={280}
        className="w-full rounded-3xl border border-teal-500/40 bg-[#06323F]"
        style={{ aspectRatio: '320 / 280' }}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          if (!holding) {
            aimAngleRef.current = (elapsed * 2.0) % (Math.PI * 2);
          }
          const chargePower = holding
            ? Math.max(0.3, Math.min(1, 0.3 + (performance.now() - holdStartRef.current) / 950))
            : 0.65;

          ctx.clearRect(0, 0, width, height);
          const bg = ctx.createRadialGradient(160, 140, 20, 160, 140, 180);
          bg.addColorStop(0, '#0E7490');
          bg.addColorStop(1, '#082F49');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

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

            if (pad.bug !== 'none') {
              ctx.font = '18px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(
                pad.bug === 'dragonfly' ? '✨' : '🪰',
                pad.x + Math.sin(elapsed * 5 + pad.id) * 5,
                pad.y - 4
              );
            }
          }

          if (me && !view.winnerId && !dunked) {
            const dJump = 40 + chargePower * 105;
            const tx = me.x + Math.cos(aimAngleRef.current) * dJump;
            const ty = me.y + Math.sin(aimAngleRef.current) * dJump;
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = holding ? '#FACC15' : 'rgba(250,204,21,0.55)';
            ctx.lineWidth = holding ? 3.5 : 2;
            ctx.beginPath();
            ctx.moveTo(me.x, me.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(tx, ty, holding ? 10 : 6, 0, Math.PI * 2);
            ctx.stroke();
          }

          for (const p of view.players) {
            ctx.fillStyle = view.simTimeMs < p.dunkUntilMs ? '#38BDF8' : p.color;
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
        disabled={Boolean(view.winnerId) || dunked}
        onPointerDown={(e) => { e.preventDefault(); startHold(); }}
        onPointerUp={(e) => { e.preventDefault(); releaseLeap(); }}
        onPointerCancel={releaseLeap}
        className={`w-full rounded-2xl py-5 text-lg font-black select-none touch-none transition active:scale-[0.98] cursor-pointer ${
          dunked
            ? 'bg-sky-950 border-2 border-sky-400 text-sky-200'
            : holding
              ? 'bg-amber-400 text-slate-950'
              : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
        }`}
      >
        {dunked ? '💦 DUNKED (1.4s)…' : holding ? 'RELEASE TO LEAP!' : '🐸 HOLD TO CHARGE & LEAP!'}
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
  name: 'Frogs',
  tagline: 'Hold to charge leap distance — catch flies & bump rivals off lily pads!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Arrow sweeps automatically. Hold to lock aim & charge leap distance; release to jump!',
    'Flies (+1), golden dragonflies (+2), bumping rivals (+1). Water dunk pauses 1.4s.',
    'Highest score at 45s wins!',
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
