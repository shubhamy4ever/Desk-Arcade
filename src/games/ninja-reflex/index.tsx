import React, { useCallback, useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialNinjaState,
  getNinjaBotAction,
  projectNinja,
  reduceNinja,
  type NinjaAction,
  type NinjaReflexState,
} from './logic';

const NinjaBoard: React.FC<GameBoardProps<NinjaReflexState, NinjaAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  useEffect(() => {
    if (!isHost || view.phase === 'finished') return;
    if (view.trial === 'quickdraw' && view.phase === 'wait') {
      const t = setTimeout(() => {
        playSfx('hit');
        dispatch({ type: 'SIGNAL_SLASH' });
      }, 1500 + Math.random() * 2500);
      return () => clearTimeout(t);
    }
    if (view.trial !== 'quickdraw') {
      let last = performance.now();
      const id = setInterval(() => {
        const now = performance.now();
        const dtMs = Math.min(64, Math.max(16, now - last));
        last = now;
        dispatch({ type: 'TICK_SIM', dtMs });
      }, 33);
      return () => clearInterval(id);
    }
  }, [isHost, view.trial, view.phase, dispatch]);

  const handleAct = useCallback(() => {
    if (view.phase === 'finished') return;
    playSfx('hit');
    dispatch({ type: 'ACT' });
  }, [view.phase, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleAct();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleAct]);

  const secsLeft = Math.max(0, Math.ceil((view.trialTimeLimitMs - view.simTimeMs) / 1000));
  const me = view.players.find((p) => p.id === myPlayerId);

  return (
    <div className="flex-1 flex flex-col items-center gap-2.5 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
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

      <div className="w-full rounded-2xl border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 flex items-center justify-between text-xs font-bold text-amber-100">
        <span className="truncate">{view.lastBanner}</span>
        {view.trial !== 'quickdraw' && <span className="font-mono shrink-0 ml-2">{secsLeft}s</span>}
      </div>

      <ArcadeCanvas
        logicalWidth={300}
        logicalHeight={240}
        className="w-full rounded-3xl border-2 border-slate-700 bg-[#0D0B18]"
        style={{ aspectRatio: '300 / 240' }}
        onClick={handleAct}
        onFrame={({ ctx, width, height }) => {
          ctx.clearRect(0, 0, width, height);
          const cx = width / 2;
          const cy = height / 2;

          if (view.trial === 'knife') {
            // Spinning wooden log + stuck knives + golden apple
            ctx.fillStyle = '#78350F';
            ctx.beginPath();
            ctx.arc(cx, cy, 48, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 4;
            ctx.stroke();

            for (const k of view.stuckKnives) {
              const ang = k.angle + view.logAngle;
              ctx.strokeStyle = '#CBD5E1';
              ctx.lineWidth = 5;
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 44);
              ctx.lineTo(cx + Math.cos(ang) * 76, cy + Math.sin(ang) * 76);
              ctx.stroke();
            }
            const aAng = view.appleAngle + view.logAngle;
            ctx.font = '20px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🍎', cx + Math.cos(aAng) * 58, cy + Math.sin(aAng) * 58);
          } else if (view.trial === 'shuriken') {
            ctx.font = '36px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🎯', cx + Math.cos(view.targetAngle) * 74, cy + Math.sin(view.targetAngle) * 74);
            ctx.fillText('💣', cx + Math.cos(view.bombAngle) * 74, cy + Math.sin(view.bombAngle) * 74);
            ctx.font = '22px serif';
            ctx.fillText('✦', cx, cy);
          } else if (view.trial === 'quickdraw') {
            ctx.fillStyle = view.phase === 'active' ? '#FBBF24' : '#1E293B';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = view.phase === 'active' ? '#0B0E14' : '#F8FAFC';
            ctx.font = '900 34px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.phase === 'active' ? '⚔️ SLASH!' : 'WAIT...', cx, cy);
          } else {
            // Bamboo Precision Chop needle
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.roundRect(24, cy - 22, width - 48, 44, 14);
            ctx.fill();
            // Green zone
            ctx.fillStyle = '#22C55E';
            ctx.fillRect(cx - 56, cy - 20, 112, 40);
            // Gold center
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(cx - 20, cy - 20, 40, 40);
            // Oscillating Needle
            const nx = cx + view.needlePos * 116;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(nx - 4, cy - 32, 8, 64);
            ctx.fillStyle = '#94A3B8';
            ctx.font = '700 11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`Chops: ${me?.chops ?? 0}/5`, cx, cy + 56);
          }
        }}
      />

      <button
        type="button"
        disabled={view.phase === 'finished'}
        onClick={handleAct}
        className={`w-full rounded-2xl py-4 text-base font-black transition active:scale-[0.98] cursor-pointer ${
          view.trial === 'quickdraw' && view.phase === 'active'
            ? 'bg-amber-400 text-slate-950 shadow-[0_0_32px_rgba(251,191,36,0.5)]'
            : 'bg-violet-500 hover:bg-violet-400 text-white'
        }`}
      >
        {view.trial === 'knife'
          ? '🔪 THROW KNIFE'
          : view.trial === 'shuriken'
            ? '✦ LAUNCH SHURIKEN'
            : view.trial === 'quickdraw'
              ? view.phase === 'active'
                ? '⚔️ SLASH!'
                : 'HOLD… WAIT FOR FLASH'
              : '🎋 CHOP BAMBOO'}{' '}
        <kbd className="hidden sm:inline ml-2 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const ninjaReflexPlugin: GamePlugin<
  NinjaReflexState,
  NinjaReflexState,
  NinjaAction,
  Record<string, never>
> = {
  id: 'ninja-reflex',
  name: 'Ninja',
  tagline: '4-round skill medley: Knife Throw, Shuriken, Quick-Draw & Bamboo Chop!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Round 1: Throw kunai into clean wood (+1) or golden apple (+2).',
    'Round 2: Shuriken targets (+2), dodge decoy bombs (−2).',
    'Round 3: Quick-Draw SLASH! flash duel (+4/+3/+2/+1, no false starts).',
    'Round 4: Bamboo Chop timing needle (gold +3, green +1).',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🥷',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialNinjaState(players),
  reduce: (s, a, id) => reduceNinja(s, a, id),
  projectForPlayer: projectNinja,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getNinjaBotAction,
  getBotMove: (s, id) => getNinjaBotAction(s, id, 'normal'),
  renderBoard: NinjaBoard,
};
