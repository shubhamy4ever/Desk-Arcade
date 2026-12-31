import React, { useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_ANTAKSHARI_CONFIG,
  createInitialAntakshariState,
  formatAntakshariLog,
  reduceAntakshari,
  type AntakshariAction,
  type AntakshariConfig,
  type AntakshariState,
} from './logic';

const AntSettings: React.FC<GameSettingsProps<AntakshariConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Singing Countdown</span>
    <div className="flex gap-1">
      {([20, 30, 45] as const).map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ timerSec: s })}
          className={`rounded-lg border px-2 py-1 font-bold cursor-pointer ${
            config.timerSec === s ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {s}s
        </button>
      ))}
    </div>
  </div>
);

const AntBoard: React.FC<GameBoardProps<AntakshariState, AntakshariAction>> = ({ view, isHost, dispatch }) => {
  const [song, setSong] = useState('');
  const [secsLeft, setSecsLeft] = useState<number>(view.config.timerSec);

  useEffect(() => {
    if (view.winnerId) return;
    let lastTick = -1;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((view.roundDeadline - Date.now()) / 1000));
      setSecsLeft(rem);
      if (rem > 0 && rem <= 3 && rem !== lastTick) {
        lastTick = rem;
        playSfx('tick');
      }
      if (rem === 0 && lastTick !== 0) {
        lastTick = 0;
        playSfx('buzzer');
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [view.roundDeadline, view.winnerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        playSfx('diceRoll');
        dispatch({ type: 'SPIN' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const pct = Math.min(100, (secsLeft / view.config.timerSec) * 100);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-3xl p-5 text-center space-y-2 border border-amber-400/35">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-slate-400">
          <span>{view.teams[view.activeTeam].name}&apos;s Turn</span>
          <span className={`font-mono ${secsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-300'}`}>
            ⏱ {secsLeft}s
          </span>
        </div>
        {/* Live Countdown Progress Bar */}
        <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
          <div
            className={`h-full w-full origin-left transition-transform duration-200 ${secsLeft <= 5 ? 'bg-rose-500' : 'bg-amber-400'}`}
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
          />
        </div>
        <div className="text-7xl font-black text-amber-300 leading-none py-1">
          {view.currentLetter}
        </div>
        <div className="text-[11px] text-slate-300">{view.lastBanner}</div>
        <button
          type="button"
          onClick={() => {
            playSfx('diceRoll');
            dispatch({ type: 'SPIN' });
          }}
          className="rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-200 cursor-pointer"
        >
          🎡 Spin New Letter <kbd className="hidden sm:inline-block ml-1 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {view.teams.map((t, i) => (
          <div
            key={t.name}
            className={`glass-panel rounded-2xl p-3 text-center border-2 ${
              view.activeTeam === i ? 'border-cyan-400' : 'border-slate-800'
            }`}
          >
            <div className="text-sm font-black text-white">{t.name}</div>
            <div className="text-2xl font-mono font-black text-cyan-300">{t.score}</div>
            <div className="text-[10px] text-slate-400">Passes: {t.passes}</div>
            <div className="text-[10px] text-slate-500 truncate mt-1">
              {view.players.filter((p) => p.team === i).map((p) => p.nickname).join(', ')}
            </div>
          </div>
        ))}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!song.trim()) return;
          playSfx('score');
          dispatch({ type: 'LOG_SONG', title: song });
          setSong('');
        }}
      >
        <input
          value={song}
          onChange={(e) => setSong(e.target.value)}
          placeholder="Log sung song (checks duplicates)..."
          className="flex-1 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none px-3 py-2 text-sm text-white"
        />
        <button type="submit" className="rounded-xl bg-emerald-400 hover:bg-emerald-300 px-4 text-sm font-black text-slate-950 cursor-pointer">
          +1
        </button>
      </form>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            playSfx('tap');
            dispatch({ type: 'PASS' });
          }}
          className="flex-1 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
        >
          Pass Turn
        </button>
        {isHost && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'END_GAME' })}
            className="rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 cursor-pointer"
          >
            End
          </button>
        )}
      </div>

      {view.usedSongs.length > 0 && (
        <div className="flex flex-wrap gap-1 justify-center">
          {view.usedSongs.slice(-12).map((s) => (
            <span key={s} className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-[10px] capitalize text-slate-400">
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export const antakshariHelperPlugin: GamePlugin<
  AntakshariState,
  AntakshariState,
  AntakshariAction,
  AntakshariConfig
> = {
  id: 'antakshari-helper',
  name: 'Antakshari Helper',
  tagline: 'Offline letter spinner, countdown timer, duplicate tracker & scoreboard',
  category: 'party',
  playStyle: 'hangout',
  avgMinutes: 10,
  supports2v2: true,
  passAndPlayReady: true,
  rulesSummary: [
    'Spin a fresh weighted Hindi/English starting letter with live countdown timer.',
    'Log songs sung to block duplicates, auto-switch teams, and pick the next ending letter.',
    'Tap End to crown the leading team!',
  ],
  minPlayers: 2,
  maxPlayers: 12,
  icon: '🎤',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_ANTAKSHARI_CONFIG,
  createInitialState: createInitialAntakshariState,
  reduce: (s, a, id) => reduceAntakshari(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s) => {
    if (s.winnerId) return null;
    if (s.usedSongs.length >= 6) return { type: 'END_GAME' };
    return { type: 'LOG_SONG', title: `Classic Tune ${s.usedSongs.length + 1}` };
  },
  formatLog: formatAntakshariLog,
  renderBoard: AntBoard,
  renderSettings: AntSettings,
};
