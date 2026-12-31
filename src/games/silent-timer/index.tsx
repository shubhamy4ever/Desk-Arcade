import React, { useCallback, useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SILENT_TIMER_CONFIG,
  createInitialSilentTimerState,
  getSilentTimerBotAction,
  projectSilentTimer,
  reduceSilentTimer,
  type SilentTimerAction,
  type SilentTimerConfig,
  type SilentTimerState,
} from './logic';

const SilentTimerSettings: React.FC<GameSettingsProps<SilentTimerConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Rounds</span>
    <div className="flex gap-1">
      {([3, 5] as const).map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ rounds: r })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.rounds === r
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {r} Rounds
        </button>
      ))}
    </div>
  </div>
);

const SilentTimerBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectSilentTimer>, SilentTimerAction>
> = ({ view, myPlayerId, isHost, dispatch }) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const myStopped = view.myStop !== null;

  useEffect(() => {
    if (view.phase !== 'counting') return;
    let raf = 0;
    const tick = () => {
      const e = Math.max(0, Date.now() - view.roundStartedAt);
      setElapsedMs(e);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view.phase, view.round, view.roundStartedAt]);

  // Host timeout guard: auto-lock AFK players at target + 5.0s
  useEffect(() => {
    if (!isHost || view.phase !== 'counting') return;
    const remaining = view.targetMs + 5000 - (Date.now() - view.roundStartedAt);
    const t = setTimeout(() => dispatch({ type: 'TIMEOUT_LOCK' }), Math.max(200, remaining));
    return () => clearTimeout(t);
  }, [isHost, view.phase, view.round, view.targetMs, view.roundStartedAt, dispatch]);

  useEffect(() => {
    if (view.phase === 'reveal' || view.phase === 'finished') {
      playSfx('winFanfare');
    }
  }, [view.phase]);

  const handleStop = useCallback(() => {
    if (view.phase !== 'counting' || myStopped) return;
    playSfx('tap');
    dispatch({ type: 'STOP', elapsedMs: Date.now() - view.roundStartedAt });
  }, [view.phase, myStopped, view.roundStartedAt, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (view.phase === 'counting') handleStop();
        else if (view.phase === 'reveal' && isHost) dispatch({ type: 'NEXT_ROUND' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view.phase, isHost, handleStop, dispatch]);

  const isHidden = elapsedMs >= view.fadeAtMs;

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      {/* Player Status Pods */}
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p) => {
          const locked = view.stoppedIds.includes(p.id);
          return (
            <div
              key={p.id}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                locked
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/70 text-slate-300'
              }`}
            >
              {p.emoji} {p.nickname}:{' '}
              <span className="font-mono text-white">{p.score}pt</span>{' '}
              {view.phase === 'counting' ? (locked ? 'LOCKED ✓' : 'WAIT…') : ''}
            </div>
          );
        })}
      </div>

      {/* Center Digital Scoreboard */}
      <div className="w-full glass-panel rounded-3xl p-5 text-center space-y-2 border-2 border-cyan-500/40">
        <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
          Round {view.round}/{view.config.rounds} · Target Time
        </div>
        <div className="text-5xl font-black font-mono text-cyan-300">
          {(view.targetMs / 1000).toFixed(2)}s
        </div>
        {view.phase === 'counting' ? (
          <div className="pt-2 transition-opacity duration-300">
            {isHidden ? (
              <div className="text-3xl font-black font-mono tracking-widest text-slate-500 animate-pulse">
                ??.??s
              </div>
            ) : (
              <div className="text-3xl font-black font-mono text-white">
                {(elapsedMs / 1000).toFixed(2)}s
              </div>
            )}
            <div className="text-[11px] text-slate-400 mt-1">
              {isHidden ? 'Stopwatch hidden — count silently!' : 'Fades at 1.50s…'}
            </div>
          </div>
        ) : (
          <div className="text-xs font-bold text-emerald-300">
            Staggered reveal — closest player takes round points!
          </div>
        )}
      </div>

      {view.phase === 'counting' ? (
        <button
          type="button"
          disabled={myStopped}
          onClick={handleStop}
          className="w-full rounded-3xl bg-amber-400 hover:bg-amber-300 active:scale-[0.97] disabled:bg-slate-800 disabled:text-emerald-300 py-8 text-2xl font-black text-slate-950 shadow-[0_0_32px_rgba(251,191,36,0.3)] transition cursor-pointer"
        >
          {myStopped
            ? `LOCKED ✓ (${view.stoppedIds.length}/${view.players.length})`
            : '⏹ STOP AT TARGET!'}
        </button>
      ) : (
        <div className="w-full space-y-2">
          {[...view.players]
            .sort(
              (a, b) =>
                Math.abs((view.stops[a.id] ?? 0) - view.targetMs) -
                Math.abs((view.stops[b.id] ?? 0) - view.targetMs)
            )
            .map((p, idx) => {
              const t = view.stops[p.id] ?? 0;
              const diff = (t - view.targetMs) / 1000;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-sm animate-pop-in ${
                    idx === 0
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <span className="font-bold" style={{ color: p.color }}>
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`} {p.emoji} {p.nickname}{' '}
                    <span className="text-[11px] font-mono text-slate-400">({p.score}pt)</span>
                  </span>
                  <span className="font-mono text-xs font-black text-white">
                    {(t / 1000).toFixed(2)}s{' '}
                    <span className={Math.abs(diff) <= 0.25 ? 'text-emerald-300' : 'text-amber-300'}>
                      ({diff >= 0 ? '+' : ''}
                      {diff.toFixed(2)}s)
                    </span>
                  </span>
                </div>
              );
            })}
          {view.phase === 'reveal' && isHost && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'NEXT_ROUND' })}
              className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
            >
              Next Round →
            </button>
          )}
        </div>
      )}
      {myPlayerId && view.phase === 'counting' && myStopped && (
        <div className="text-[11px] text-slate-500">Your stop time is secret until everyone locks in.</div>
      )}
    </div>
  );
};

export const silentTimerPlugin: GamePlugin<
  SilentTimerState,
  ReturnType<typeof projectSilentTimer>,
  SilentTimerAction,
  SilentTimerConfig
> = {
  id: 'silent-timer',
  name: 'Timer',
  tagline: 'Stopwatch fades at 1.50s — stop silently at the exact target time!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Target time is between 4.00s and 11.00s. Stopwatch hides completely at 1.50s.',
    'Tap STOP (or Space) once when you think the target hit. Auto-locks at target + 5s.',
    '3/2/1 pts per round across 3 rounds (tiebreaker: lowest average error in ms).',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '⏱️',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_SILENT_TIMER_CONFIG,
  createInitialState: createInitialSilentTimerState,
  reduce: (s, a, id) => reduceSilentTimer(s, a, id),
  projectForPlayer: projectSilentTimer,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getSilentTimerBotAction,
  getBotMove: (s, id) => getSilentTimerBotAction(s, id, 'normal'),
  renderBoard: SilentTimerBoard,
  renderSettings: SilentTimerSettings,
};
