import React, { useCallback, useEffect, useRef } from 'react';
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
  const particlesRef = useRef(new ParticleSystem(110, 8));

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'STEP_SIM' }), 110);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  const handleFlip = useCallback(() => {
    if (view.winnerId) return;
    playSfx('bounce');
    dispatch({ type: 'FLIP' });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleFlip]);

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
            <div className="text-[11px] font-mono font-black text-white">
              {'❤️'.repeat(Math.max(0, p.lives))} · {p.score}pt
            </div>
          </div>
        ))}
      </div>

      <div className="w-full text-center text-xs font-bold text-amber-200">{view.lastBanner}</div>

      <ArcadeCanvas
        logicalWidth={300}
        logicalHeight={300}
        className="w-full max-w-[320px] aspect-square rounded-3xl border-2 border-fuchsia-500/50 bg-[#0D0B1B]"
        onClick={handleFlip}
        onFrame={({ ctx, width, height, dt }) => {
          ctx.clearRect(0, 0, width, height);
          const now = Date.now();
          // Bumpers
          view.bumpers.forEach((b, idx) => {
            const lit = view.lastHitBumper === idx;
            ctx.fillStyle = lit ? '#FDE047' : '#A855F7';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          });

          // Flippers guarding each edge
          for (const p of view.players) {
            if (p.lives <= 0) continue;
            const active = now <= p.flipperActiveUntil;
            ctx.fillStyle = active ? '#FFFFFF' : p.color;
            if (p.side === 'bottom') ctx.fillRect(85, height - 12, 130, 10);
            if (p.side === 'top') ctx.fillRect(85, 2, 130, 10);
            if (p.side === 'left') ctx.fillRect(2, 85, 10, 130);
            if (p.side === 'right') ctx.fillRect(width - 12, 85, 10, 130);
          }

          particlesRef.current.trailDot(view.ball.x, view.ball.y, '#F472B6', 6, 0.16);
          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(view.ball.x, view.ball.y, 10, 0, Math.PI * 2);
          ctx.fill();
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleFlip}
        className="w-full rounded-2xl bg-fuchsia-500 hover:bg-fuchsia-400 active:scale-[0.98] py-4 text-base font-black text-white cursor-pointer"
      >
        ⚡ FLIP! <kbd className="hidden sm:inline ml-2 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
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
  name: 'Multiplayer Pinball',
  tagline: 'Neon bumpers & one-button flippers guarding your pocket!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap FLIP (or Space) to activate your edge flipper and deflect incoming shots.',
    '5 deflections or last player with lives wins!',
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

