import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialPigeonState,
  getPigeonBotAction,
  projectPigeon,
  reducePigeon,
  type PigeonAction,
  type PigeonState,
} from './logic';

const PigeonBoard: React.FC<GameBoardProps<PigeonState, PigeonAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const blockedRef = useRef(false);
  const particlesRef = useRef(new ParticleSystem(100, 10));
  const lastSeqRef = useRef(view.seq);

  useEffect(() => {
    if (view.seq !== lastSeqRef.current) {
      lastSeqRef.current = view.seq;
      if (view.lastHit) {
        playSfx('score');
        particlesRef.current.burstSparks(160, 115, '#FBBF24', 12, 140);
        particlesRef.current.spawnText(160, 92, '+1 FED!', '#FBBF24', 1.1);
      } else {
        playSfx('bounce');
        particlesRef.current.spawnText(160, 145, 'BOUNCE!', '#FB7185', 1.0);
      }
    }
  }, [view.seq, view.lastHit]);

  const handleFlick = useCallback(() => {
    if (view.winnerId) return;
    dispatch({ type: 'FLICK', blocked: blockedRef.current });
  }, [view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleFlick]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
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
              {p.score}/{view.targetHits}
            </div>
          </div>
        ))}
      </div>

      <div className="w-full rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-center text-xs font-bold text-amber-100">
        {view.lastBanner}
      </div>

      <ArcadeCanvas
        logicalWidth={320}
        logicalHeight={240}
        className="w-full rounded-3xl border border-slate-700/80 bg-[#0F141D]"
        style={{ aspectRatio: '320 / 240' }}
        onClick={handleFlick}
        onFrame={({ ctx, width, height, dt, elapsed }) => {
          ctx.clearRect(0, 0, width, height);
          const cx = width / 2;
          const bob = Math.sin(elapsed * 4) * 4;
          const blockerX = cx + Math.sin(elapsed * 2.5) * 95;
          blockedRef.current = Math.abs(blockerX - cx) < 38;

          // Center pigeon lane guide
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = 'rgba(251,191,36,0.28)';
          ctx.beginPath();
          ctx.moveTo(cx, 70);
          ctx.lineTo(cx, height - 30);
          ctx.stroke();
          ctx.setLineDash([]);

          // Pigeon plaza
          ctx.fillStyle = 'rgba(251,191,36,0.12)';
          ctx.beginPath();
          ctx.arc(cx, 66, 42, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '42px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🐦', cx, 66 + bob);

          // Moving Umbrella Blocker
          ctx.font = '38px serif';
          ctx.fillText('☂️', blockerX, 148);

          // Crumb launcher
          ctx.font = '26px serif';
          ctx.fillText('🥖', cx, height - 24);

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
        }}
      />

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleFlick}
        className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] py-4 text-base font-black text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.3)] cursor-pointer"
      >
        🥖 FLICK CRUMB <kbd className="hidden sm:inline ml-2 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const feedThePigeonPlugin: GamePlugin<
  PigeonState,
  PigeonState,
  PigeonAction,
  Record<string, never>
> = {
  id: 'feed-the-pigeon',
  name: 'Feed the Pigeon',
  tagline: 'Time your crumb flicks past the moving umbrella to feed the flock!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap FLICK (or Space) when the drifting umbrella clears the center lane.',
    'Clean shots feed the pigeon (+1); hitting the umbrella bounces away.',
    'First to 8 hits wins!',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🐦',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialPigeonState(players),
  reduce: (s, a, id) => reducePigeon(s, a, id),
  projectForPlayer: projectPigeon,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getPigeonBotAction,
  getBotMove: (s, id) => getPigeonBotAction(s, id, 'normal'),
  renderBoard: PigeonBoard,
};

