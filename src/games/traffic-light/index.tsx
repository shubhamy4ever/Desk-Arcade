import React, { useCallback, useEffect } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialTrafficState,
  getTrafficBotAction,
  projectTraffic,
  reduceTraffic,
  type TrafficLightAction,
  type TrafficLightState,
} from './logic';

const TrafficBoard: React.FC<GameBoardProps<TrafficLightState, TrafficLightAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const delay =
      view.signal === 'green'
        ? 1800 + Math.random() * 1400
        : view.signal === 'yellow'
          ? 700
          : 1500 + Math.random() * 1100;
    const t = setTimeout(() => dispatch({ type: 'CYCLE_SIGNAL' }), delay);
    return () => clearTimeout(t);
  }, [isHost, view.signal, view.winnerId, view.phaseChangedAt, dispatch]);

  const handleSprint = useCallback(() => {
    if (view.winnerId) return;
    if (view.signal === 'red') playSfx('buzzer');
    else playSfx('tap');
    dispatch({ type: 'STEP' });
  }, [view.winnerId, view.signal, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleSprint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSprint]);

  const signalStyle =
    view.signal === 'green'
      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-[0_0_32px_rgba(16,185,129,0.35)]'
      : view.signal === 'yellow'
        ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.3)]'
        : 'border-rose-500 bg-rose-500/25 text-rose-100 shadow-[0_0_36px_rgba(244,63,94,0.45)] animate-pulse';

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      {/* Big Traffic Signal */}
      <div className={`w-full rounded-3xl border-2 py-4 px-4 text-center transition ${signalStyle}`}>
        <div className="text-3xl font-black tracking-wider">
          {view.signal === 'green' ? '🟢 GREEN' : view.signal === 'yellow' ? '🟡 YELLOW' : '🔴 RED — FREEZE!'}
        </div>
        <div className="text-xs font-semibold opacity-90 mt-1">{view.lastBanner}</div>
      </div>

      {/* Neon Track Lanes */}
      <div className="w-full glass-panel rounded-3xl p-3 space-y-2.5">
        {view.players.map((p) => {
          const pct = Math.min(100, (p.pos / view.finishPos) * 100);
          return (
            <div key={p.id} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span style={{ color: p.color }}>
                  {p.emoji} {p.nickname} {p.id === myPlayerId ? '(You)' : ''}
                </span>
                <span className="font-mono text-slate-300">{Math.round(pct)}%</span>
              </div>
              <div className="relative h-6 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${Math.max(4, pct)}%`, backgroundColor: p.color }}
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px]">🏁</span>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={Boolean(view.winnerId)}
        onClick={handleSprint}
        className={`w-full rounded-3xl py-7 text-xl font-black transition active:scale-[0.97] cursor-pointer ${
          view.signal === 'red'
            ? 'bg-rose-900/60 border-2 border-rose-500 text-rose-200'
            : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.3)]'
        }`}
      >
        {view.signal === 'red' ? 'DON’T TAP! (RED)' : '🏃 TAP TO SPRINT!'}
      </button>
    </div>
  );
};

export const trafficLightPlugin: GamePlugin<
  TrafficLightState,
  TrafficLightState,
  TrafficLightAction,
  Record<string, never>
> = {
  id: 'traffic-light',
  name: 'Traffic Light',
  tagline: 'Red Light, Green Light sprint — freeze on RED or get knocked back!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Tap RUN (or Space) repeatedly on GREEN and YELLOW to sprint forward.',
    'Freeze completely on RED — moving triggers a siren penalty (−12m & stun).',
    'First player to 100% wins!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🚦',
  accentColor: '#10B981',
  defaultConfig: {},
  createInitialState: (players) => createInitialTrafficState(players),
  reduce: (s, a, id) => reduceTraffic(s, a, id),
  projectForPlayer: projectTraffic,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getTrafficBotAction,
  getBotMove: (s, id) => getTrafficBotAction(s, id, 'normal'),
  renderBoard: TrafficBoard,
};

