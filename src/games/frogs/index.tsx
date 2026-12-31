import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  FROG_START_X,
  FROG_START_Y,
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
  const aimAngleRef = useRef(-Math.PI / 2);
  const [holding, setHolding] = useState(false);
  const holdStartRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem(130, 12));
  const lastJumpSeqRef = useRef(0);
  const activePlayer = view.players[view.turnIndex];
  const isMyTurn = activePlayer?.id === myPlayerId && !view.winnerId;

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
    const lj = view.lastJump;
    if (!lj || lj.seq === lastJumpSeqRef.current) return;
    lastJumpSeqRef.current = lj.seq;
    if (lj.pts === 0) {
      playSfx('bounce');
      particlesRef.current.spawnRipple(lj.x, lj.y, '#38BDF8', 58);
      particlesRef.current.spawnText(lj.x, lj.y - 12, 'SPLASH 0', '#38BDF8', 0.95);
    } else if (lj.pts >= 10) {
      playSfx('winFanfare');
      particlesRef.current.burstConfetti(lj.x, lj.y, 26);
      particlesRef.current.spawnText(lj.x, lj.y - 14, '+10 BULLSEYE!', '#FACC15', 1.15);
    } else {
      playSfx('score');
      particlesRef.current.burstSparks(lj.x, lj.y, '#4ADE80', 12, 120);
      particlesRef.current.spawnText(lj.x, lj.y - 12, `+${lj.pts}`, '#FACC15', 1.05);
    }
  }, [view.lastJump]);

  const startHold = () => {
    if (!isMyTurn) return;
    setHolding(true);
    holdStartRef.current = performance.now();
  };

  const releaseLeap = () => {
    if (!holding || !isMyTurn) return;
    setHolding(false);
    const heldMs = performance.now() - holdStartRef.current;
    const power = Math.max(0.15, Math.min(1, 0.15 + heldMs / 950));
    dispatch({ type: 'JUMP', angle: aimAngleRef.current, power });
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startHold();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        releaseLeap();
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full shrink-0">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2 py-1 text-center ${
              idx === view.turnIndex && !view.winnerId ? 'bg-slate-800 scale-105' : 'bg-slate-900/70'
            }`}
            style={{ borderColor: idx === view.turnIndex ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">{p.score} pt</div>
          </div>
        ))}
      </div>

      <div className="w-full shrink-0 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 flex items-center justify-between text-xs font-bold text-emerald-100">
        <span className="truncate">{view.lastBanner}</span>
        <span className="font-mono shrink-0 ml-2 text-amber-300">
          R{view.round}/{view.maxRounds} {view.round === 1 ? 'STATIC' : 'MOVING'}
        </span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={320}
          logicalHeight={284}
          className="rounded-3xl border border-teal-500/40 bg-[#06323F]"
          style={{
            width: 'min(100cqw, calc(100cqh * 320 / 284))',
            height: 'min(100cqh, calc(100cqw * 284 / 320))',
          }}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          if (!holding) {
            // Sweeps smoothly across the target fan (-145° to -35°)
            aimAngleRef.current = -Math.PI / 2 + Math.sin(elapsed * 1.9) * 0.85;
          }
          const chargePower = holding
            ? Math.max(0.15, Math.min(1, 0.15 + (performance.now() - holdStartRef.current) / 950))
            : 0.58;

          ctx.clearRect(0, 0, width, height);
          const bg = ctx.createRadialGradient(160, 120, 20, 160, 120, 195);
          bg.addColorStop(0, '#0E7490');
          bg.addColorStop(1, '#082F49');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, width, height);

          // Concentric Frog Darts Target (1 / 3 / 5 / 10)
          const rings: Array<[number, string, string]> = [
            [78, '#10B981', '+1'],
            [54, '#06B6D4', '+3'],
            [32, '#EF4444', '+5'],
            [14, '#FACC15', '+10'],
          ];
          for (const [r, col, lbl] of rings) {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(view.targetX, view.targetY, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = r === 14 ? '#0B0E14' : '#FFFFFF';
            ctx.font = '900 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lbl, view.targetX, r === 14 ? view.targetY : view.targetY - r + 9);
          }

          // Landed Frog Markers for current round
          for (const m of view.markers) {
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(m.x, m.y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.font = '11px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🐸', m.x, m.y);
          }

          // Bottom Launch Pad
          ctx.fillStyle = '#15803D';
          ctx.beginPath();
          ctx.ellipse(FROG_START_X, FROG_START_Y + 4, 28, 14, 0, 0, Math.PI * 2);
          ctx.fill();

          // Aim Laser + Power Landing Reticle for Active Player
          if (isMyTurn) {
            const dJump = 55 + chargePower * 185;
            const lx = FROG_START_X + Math.cos(aimAngleRef.current) * dJump;
            const ly = FROG_START_Y + Math.sin(aimAngleRef.current) * dJump;
            ctx.setLineDash([6, 5]);
            ctx.strokeStyle = holding ? '#FACC15' : 'rgba(250,204,21,0.7)';
            ctx.lineWidth = holding ? 3.5 : 2;
            ctx.beginPath();
            ctx.moveTo(FROG_START_X, FROG_START_Y);
            ctx.lineTo(lx, ly);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = holding ? '#FACC15' : '#FFFFFF';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(lx, ly, holding ? 10 : 7, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Active Frog on Launch Pad
          if (activePlayer && !view.winnerId) {
            ctx.fillStyle = activePlayer.color;
            ctx.beginPath();
            ctx.arc(FROG_START_X, FROG_START_Y, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.font = '20px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🐸', FROG_START_X, FROG_START_Y);
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />
      </div>

      <button
        type="button"
        disabled={!isMyTurn}
        onPointerDown={(e) => { e.preventDefault(); startHold(); }}
        onPointerUp={(e) => { e.preventDefault(); releaseLeap(); }}
        onPointerCancel={releaseLeap}
        className={`w-full shrink-0 rounded-2xl py-4 sm:py-5 text-lg font-black select-none touch-none transition active:scale-[0.98] cursor-pointer disabled:opacity-45 ${
          holding
            ? 'bg-amber-400 text-slate-950'
            : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
        }`}
      >
        {!isMyTurn
          ? `Waiting for ${activePlayer?.nickname ?? 'player'}…`
          : holding
            ? '🎯 RELEASE TO JUMP!'
            : '🐸 HOLD TO LOCK AIM & CHARGE JUMP!'}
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
  tagline: 'Turn-based Frog Darts — Round 1 static, then moving concentric target!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Turn-by-turn across 4 rounds: Round 1 is STATIC; Rounds 2–4 MOVE faster each round!',
    'Hold to lock the sweeping aim arrow & charge jump power; release to land on the dartboard.',
    'Scoring: Gold Bullseye +10, Red +5, Cyan +3, Green +1, Water 0. Highest total wins!',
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
  getCurrentTurnPlayerId: (s) => (s.winnerId ? null : s.players[s.turnIndex]?.id ?? null),
  getBotAction: getFrogsBotAction,
  getBotMove: (s, id) => getFrogsBotAction(s, id, 'normal'),
  renderBoard: FrogsBoard,
};
