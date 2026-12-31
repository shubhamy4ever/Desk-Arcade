import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialPinballState,
  getPinballBotAction,
  projectPinball,
  reducePinball,
  type PinballAction,
  type PinballState,
} from './logic';

const PinballBoard: React.FC<GameBoardProps<PinballState, PinballAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(120, 8));
  const smoothBallsRef = useRef<Record<number, { x: number; y: number }>>({});
  const lastPauseRef = useRef(false);

  useEffect(() => {
    const active = view.scorePauseMs > 0;
    if (active && !lastPauseRef.current) {
      playSfx('buzzer');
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

  useEffect(() => {
    if (view.multiballFlash) playSfx('score');
  }, [view.multiballFlash, view.balls.length]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        playSfx('bounce');
        dispatch({ type: 'FLIP_DOWN' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'FLIP_UP' });
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [dispatch]);

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full shrink-0">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border px-2 py-1 text-center bg-slate-900/70"
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)' }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-[11px] font-mono font-black text-white">
              {'♥'.repeat(Math.max(0, p.lives))} · {p.score}pt
            </div>
          </div>
        ))}
      </div>

      <div className="text-xs font-bold text-amber-200 text-center shrink-0">{view.lastBanner}</div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={300}
          logicalHeight={300}
          className="rounded-3xl border-2 border-fuchsia-500/50 bg-[#0D0B1B]"
          style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          view.bumpers.forEach((b, idx) => {
            ctx.fillStyle = view.lastHitBumper === idx ? '#FDE047' : '#A855F7';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          });

          for (const p of view.players) {
            if (p.lives <= 0) continue;
            ctx.fillStyle = p.flipperHeld ? '#FFFFFF' : p.color;
            if (p.side === 'bottom') ctx.fillRect(80, height - (p.flipperHeld ? 18 : 10), 140, 10);
            if (p.side === 'top') ctx.fillRect(80, p.flipperHeld ? 8 : 0, 140, 10);
            if (p.side === 'left') ctx.fillRect(p.flipperHeld ? 8 : 0, 80, 10, 140);
            if (p.side === 'right') ctx.fillRect(width - (p.flipperHeld ? 18 : 10), 80, 10, 140);
          }

          const k = Math.min(1, dt * 24);
          for (const ball of view.balls) {
            const sb = smoothBallsRef.current[ball.id];
            let bx = ball.x;
            let by = ball.y;
            if (sb && Math.hypot(ball.x - sb.x, ball.y - sb.y) < 90) {
              bx = sb.x + (ball.x - sb.x) * k;
              by = sb.y + (ball.y - sb.y) * k;
            }
            smoothBallsRef.current[ball.id] = { x: bx, y: by };
            particlesRef.current.trailDot(bx, by, '#F472B6', 5, 0.14);
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(bx, by, 10, 0, Math.PI * 2);
            ctx.fill();
          }

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          if (view.scorePauseMs > 0 && view.scoreOverlay) {
            ctx.fillStyle = 'rgba(11,14,20,0.68)';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#FB7185';
            ctx.font = '900 22px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 8);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(width / 2 - 60, height / 2 + 18, 120, 5);
            ctx.fillStyle = '#FB7185';
            ctx.fillRect(width / 2 - 60, height / 2 + 18, 120 * Math.min(1, view.scorePauseMs / 2400), 5);
          }
        }}
      />
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onPointerDown={(e) => { e.preventDefault(); playSfx('bounce'); dispatch({ type: 'FLIP_DOWN' }); }}
        onPointerUp={(e) => { e.preventDefault(); dispatch({ type: 'FLIP_UP' }); }}
        onPointerCancel={() => dispatch({ type: 'FLIP_UP' })}
        className="w-full shrink-0 rounded-2xl bg-fuchsia-500 hover:bg-fuchsia-400 active:scale-[0.98] py-4 sm:py-5 text-lg font-black text-white select-none touch-none cursor-pointer"
      >
        ⚡ HOLD TO FLIP! <kbd className="hidden sm:inline ml-2 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const pinballPlugin: GamePlugin<
  PinballState,
  PinballState,
  PinballAction,
  Record<string, never>
> = {
  id: 'pinball',
  name: 'Pinball',
  tagline: 'Neon bumpers, flippers & MULTIBALL chaos — 5 lives!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Hold FLIP (or Space) to raise your flippers and guard your goal slot.',
    'Every 8 bumper hits spawns MULTIBALL (up to 3 balls at once)!',
    'Start with 5 lives. Last standing wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚡',
  accentColor: '#E879F9',
  defaultConfig: {},
  createInitialState: (players) => createInitialPinballState(players),
  reduce: (s, a, id) => reducePinball(s, a, id),
  projectForPlayer: projectPinball,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getPinballBotAction,
  getBotMove: (s, id) => getPinballBotAction(s, id, 'normal'),
  renderBoard: PinballBoard,
};
