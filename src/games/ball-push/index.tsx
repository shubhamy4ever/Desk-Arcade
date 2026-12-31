import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialBallPushState,
  getBallPushBotAction,
  projectBallPush,
  reduceBallPush,
  type BallPushAction,
  type BallPushState,
} from './logic';

const BallPushBoard: React.FC<GameBoardProps<BallPushState, BallPushAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const holdStartRef = useRef<number>(0);
  const smoothBallRef = useRef<{ x: number; y: number } | null>(null);
  const lastPauseRef = useRef(false);

  useEffect(() => {
    const active = view.scorePauseMs > 0;
    if (active && !lastPauseRef.current) {
      playSfx('score');
    }
    lastPauseRef.current = active;
  }, [view.scorePauseMs]);

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'STEP_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  const onFireDown = () => { holdStartRef.current = performance.now(); };
  const onFireUp = () => {
    if (view.winnerId) return;
    const held = performance.now() - holdStartRef.current;
    const power = held >= 550 ? 2.5 : 1;
    playSfx(power > 1 ? 'explosion' : 'hit');
    dispatch({ type: 'FIRE', power });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="w-full shrink-0 glass-panel rounded-2xl px-4 py-2 flex items-center justify-between text-base font-black font-mono">
        <span className="text-cyan-300">BOT {view.scores[0]}</span>
        <span className="text-[11px] text-slate-400">FIRST TO {view.targetGoals}</span>
        <span className="text-rose-300">{view.scores[1]} TOP</span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={280}
          logicalHeight={340}
          className="rounded-3xl border-2 border-emerald-500/40 bg-[#0B111A]"
          style={{
            width: 'min(100cqw, calc(100cqh * 280 / 340))',
            height: 'min(100cqh, calc(100cqw * 340 / 280))',
          }}
        onFrame={({ ctx, width, height, dt }) => {
          const k = Math.min(1, dt * 22);
          const sb = smoothBallRef.current;
          let bx = view.ball.x;
          let by = view.ball.y;
          if (sb && Math.hypot(view.ball.x - sb.x, view.ball.y - sb.y) < 80) {
            bx = sb.x + (view.ball.x - sb.x) * k;
            by = sb.y + (view.ball.y - sb.y) * k;
          }
          smoothBallRef.current = { x: bx, y: by };

          ctx.clearRect(0, 0, width, height);
          // Goal zones
          ctx.fillStyle = 'rgba(244,63,94,0.2)';
          ctx.fillRect(0, 0, width, 30);
          ctx.fillStyle = 'rgba(34,211,238,0.2)';
          ctx.fillRect(0, height - 30, width, 30);

          // Heavy Glowing GREEN BALL
          ctx.fillStyle = '#22C55E';
          ctx.beginPath();
          ctx.arc(bx, by, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#86EFAC';
          ctx.lineWidth = 4;
          ctx.stroke();

          // Orbs
          for (const o of view.orbs) {
            ctx.fillStyle = o.color;
            ctx.beginPath();
            ctx.arc(o.x, o.y, o.power > 1 ? 10 : 6, 0, Math.PI * 2);
            ctx.fill();
          }

          // Sweeping Turrets
          for (const t of view.turrets) {
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(t.x, t.y);
            ctx.lineTo(t.x + Math.cos(t.aimAngle) * 26, t.y + Math.sin(t.aimAngle) * 26);
            ctx.stroke();
            ctx.fillStyle = t.color;
            ctx.beginPath();
            ctx.arc(t.x, t.y, 14, 0, Math.PI * 2);
            ctx.fill();
          }

          if (view.scorePauseMs > 0 && view.scoreOverlay) {
            ctx.fillStyle = 'rgba(11,14,20,0.68)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#4ADE80';
            ctx.font = '900 20px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 14);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 18px ui-monospace, monospace';
            ctx.fillText(`${view.scores[0]} — ${view.scores[1]}`, width / 2, height / 2 + 16);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(width / 2 - 70, height / 2 + 38, 140, 5);
            ctx.fillStyle = '#4ADE80';
            ctx.fillRect(width / 2 - 70, height / 2 + 38, 140 * Math.min(1, view.scorePauseMs / 2800), 5);
          }
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onPointerDown={(e) => { e.preventDefault(); onFireDown(); }}
        onPointerUp={(e) => { e.preventDefault(); onFireUp(); }}
        className="w-full shrink-0 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.97] py-4 sm:py-5 text-base font-black text-slate-950 select-none touch-none cursor-pointer"
      >
        🔮 TAP TO FIRE (HOLD 0.6s = POWER ORB!)
      </button>
    </div>
  );
};

export const ballPushPlugin: GamePlugin<
  BallPushState,
  BallPushState,
  BallPushAction,
  Record<string, never>
> = {
  id: 'ball-push',
  name: 'Ball Push',
  tagline: 'Turret push battle — blast the heavy green ball across the goal line!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Turrets sweep automatically. Tap to rapid-fire energy orbs at the green ball!',
    'Hold 0.6s and release to launch a 2.5× Power Orb. First to 3 goals wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🔮',
  accentColor: '#22C55E',
  defaultConfig: {},
  createInitialState: (players) => createInitialBallPushState(players),
  reduce: (s, a, id) => reduceBallPush(s, a, id),
  projectForPlayer: projectBallPush,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getBallPushBotAction,
  getBotMove: (s, id) => getBallPushBotAction(s, id, 'normal'),
  renderBoard: BallPushBoard,
};
