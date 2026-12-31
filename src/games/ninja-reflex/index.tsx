import React, { useCallback, useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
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
    if (!isHost || view.phase !== 'wait') return;
    const delay = 1400 + Math.random() * 2400;
    const t = setTimeout(() => {
      playSfx('hit');
      dispatch({ type: 'SIGNAL' });
    }, delay);
    return () => clearTimeout(t);
  }, [isHost, view.phase, view.round, dispatch]);

  const handleStrike = useCallback(() => {
    if (view.phase === 'round-end' || view.phase === 'finished') return;
    playSfx(view.phase === 'wait' ? 'buzzer' : 'hit');
    dispatch({ type: 'STRIKE' });
  }, [view.phase, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (view.phase === 'round-end' && isHost) dispatch({ type: 'NEXT_ROUND' });
        else handleStrike();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view.phase, isHost, handleStrike, dispatch]);

  const locked = view.falseStarted.includes(myPlayerId);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 px-2 py-1.5 text-center"
          >
            <div className="text-[11px] font-bold truncate" style={{ color: p.color }}>
              {p.emoji} {p.nickname}
            </div>
            <div className="text-xs font-mono font-black text-white">{p.score} pts</div>
          </div>
        ))}
      </div>

      <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
        Round {view.round}/{view.maxRounds}
      </div>

      <button
        type="button"
        disabled={locked || view.phase === 'round-end' || view.phase === 'finished'}
        onClick={handleStrike}
        className={`w-full flex-1 min-h-[240px] rounded-3xl border-4 flex flex-col items-center justify-center gap-2 font-black transition active:scale-[0.97] cursor-pointer ${
          view.phase === 'strike'
            ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_48px_rgba(251,191,36,0.5)]'
            : locked
              ? 'border-rose-500/50 bg-rose-950/60 text-rose-300'
              : 'border-slate-700 bg-slate-900/90 text-slate-200'
        }`}
      >
        <span className="text-5xl">
          {view.phase === 'strike' ? '⚔️' : view.phase === 'round-end' ? '🏆' : '🥷'}
        </span>
        <span className="text-3xl tracking-wider">
          {view.phase === 'strike'
            ? 'STRIKE!'
            : locked
              ? 'FALSE START'
              : view.phase === 'round-end'
                ? 'ROUND OVER'
                : 'WAIT...'}
        </span>
        <span className="text-xs opacity-80 px-4 text-center">{view.lastBanner}</span>
      </button>

      {view.phase === 'round-end' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Duel Round →
        </button>
      )}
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
  name: 'Ninja Reflex',
  tagline: '4-round showdown — strike fastest on the flash without false-starting!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Wait for the screen to flash bright gold with STRIKE!.',
    'Tapping early triggers a false-start lockout for that round.',
    'Fastest legal strike wins the round; highest after 4 rounds wins!',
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

