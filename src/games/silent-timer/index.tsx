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
          Best of {r}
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
    const start = performance.now();
    const tick = () => {
      setElapsedMs(performance.now() - start);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view.phase, view.round]);

  const handleStop = useCallback(() => {
    if (view.phase !== 'counting' || myStopped) return;
    playSfx('tap');
    dispatch({ type: 'STOP', elapsedMs });
  }, [view.phase, myStopped, elapsedMs, dispatch]);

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

  const isHidden = elapsedMs > 2000;

  return (
    <div className="flex-1 flex flex-col items-center gap-4 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="w-full glass-panel rounded-3xl p-5 text-center space-y-2 border border-cyan-500/35">
        <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
          Round {view.round}/{view.config.rounds} · Target Time
        </div>
        <div className="text-5xl font-black font-mono text-cyan-300">
          {(view.targetMs / 1000).toFixed(2)}s
        </div>
        {view.phase === 'counting' ? (
          <div className="pt-2">
            {isHidden ? (
              <div className="text-2xl font-black tracking-widest text-slate-500 animate-pulse">
                ??.??s (COUNT IN HEAD)
              </div>
            ) : (
              <div className="text-3xl font-black font-mono text-white">
                {(elapsedMs / 1000).toFixed(2)}s
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs font-bold text-emerald-300">
            Closest player wins Round {view.round}!
          </div>
        )}
      </div>

      {view.phase === 'counting' ? (
        <button
          type="button"
          disabled={myStopped}
          onClick={handleStop}
          className="w-full rounded-3xl bg-amber-400 hover:bg-amber-300 active:scale-[0.97] disabled:bg-slate-800 disabled:text-slate-400 py-8 text-2xl font-black text-slate-950 shadow-[0_0_32px_rgba(251,191,36,0.3)] transition cursor-pointer"
        >
          {myStopped ? `LOCKED (${view.stoppedIds.length}/${view.players.length})` : '⏹ STOP NOW!'}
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
                  className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-sm ${
                    idx === 0
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <span className="font-bold" style={{ color: p.color }}>
                    {idx === 0 ? '🥇' : `#${idx + 1}`} {p.emoji} {p.nickname} ({p.score}W)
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

      {/* Compact Player Status */}
      {view.phase === 'counting' && (
        <div className="flex flex-wrap gap-1.5 justify-center">
          {view.players.map((p) => {
            const done = view.stoppedIds.includes(p.id);
            return (
              <span
                key={p.id}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  done
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                {p.emoji} {p.nickname} {done ? '✓' : p.id === myPlayerId ? '•' : '...'}
              </span>
            );
          })}
        </div>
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
  name: 'Silent Timer',
  tagline: 'The clock fades hidden after 2s — stop silently at the exact target!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Each round sets a target time between 5.5s and 9.5s.',
    'The live stopwatch disappears after 2.0 seconds.',
    'Count silently and tap STOP (or Space). Closest to target wins the round!',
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

