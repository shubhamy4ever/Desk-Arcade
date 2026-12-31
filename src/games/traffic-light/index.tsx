import React, { useEffect } from 'react';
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
  const me = view.players.find((p) => p.id === myPlayerId);

  // Host drives F1 5-lamp sequence & random tension hold
  useEffect(() => {
    if (!isHost || view.phase === 'finished') return;
    if (view.phase === 'ready') {
      const t = setTimeout(() => dispatch({ type: 'START_COUNTDOWN' }), 8000);
      return () => clearTimeout(t);
    }
    if (view.phase === 'lamps') {
      playSfx('countdown');
      const t = setTimeout(() => dispatch({ type: 'ADVANCE_LAMP' }), 650);
      return () => clearTimeout(t);
    }
    if (view.phase === 'hold') {
      const t = setTimeout(() => {
        playSfx('score');
        dispatch({ type: 'LIGHTS_OUT' });
      }, view.holdDurationMs);
      return () => clearTimeout(t);
    }
  }, [isHost, view.phase, view.litLamps, view.holdDurationMs, dispatch]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (view.phase === 'ready') dispatch({ type: 'HOLD_DOWN' });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (view.phase === 'lamps' || view.phase === 'hold' || view.phase === 'go') {
          dispatch({ type: 'RELEASE' });
        } else if (view.phase === 'reveal' && isHost) {
          dispatch({ type: 'NEXT_ROUND' });
        }
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [view.phase, isHost, dispatch]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
              p.failed
                ? 'border-rose-500/70 bg-rose-500/15 text-rose-200'
                : p.reactionMs !== null
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                  : p.holding
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300'
            }`}
          >
            {p.emoji} {p.nickname} ({p.score}pt){' '}
            {p.failed ? '✗' : p.reactionMs !== null ? `${p.reactionMs}ms` : p.holding ? 'HOLD' : ''}
          </div>
        ))}
      </div>

      {/* 5-Lamp Formula 1 Gantry */}
      <div className="w-full glass-panel rounded-3xl p-5 border-2 border-slate-700 text-center space-y-3">
        <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Round {view.round}/{view.maxRounds} · F1 Starting Gantry
        </div>
        <div className="flex items-center justify-center gap-3 py-2">
          {[1, 2, 3, 4, 5].map((n) => {
            const lit = n <= view.litLamps;
            return (
              <div
                key={n}
                className={`h-12 w-12 rounded-full border-4 transition-colors duration-100 ${
                  lit
                    ? 'bg-rose-500 border-rose-200 shadow-[0_0_28px_rgba(244,63,94,0.85)]'
                    : view.phase === 'go'
                      ? 'bg-emerald-400/20 border-emerald-400'
                      : 'bg-slate-950 border-slate-800'
                }`}
              />
            );
          })}
        </div>
        <div className="text-xs font-black text-amber-200">{view.lastBanner}</div>
      </div>

      {view.phase === 'reveal' && isHost ? (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-4 text-base font-black text-slate-950 cursor-pointer"
        >
          Next Round →
        </button>
      ) : (
        <button
          type="button"
          disabled={Boolean(me?.failed || me?.reactionMs !== null || view.phase === 'finished')}
          onPointerDown={(e) => {
            e.preventDefault();
            if (view.phase === 'ready') {
              playSfx('tap');
              dispatch({ type: 'HOLD_DOWN' });
            }
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            if (view.phase === 'lamps' || view.phase === 'hold' || view.phase === 'go') {
              dispatch({ type: 'RELEASE' });
            }
          }}
          className={`w-full rounded-3xl py-9 text-2xl font-black select-none touch-none transition active:scale-[0.98] cursor-pointer ${
            me?.failed
              ? 'bg-rose-950 border-2 border-rose-500 text-rose-300'
              : view.phase === 'go'
                ? 'bg-emerald-400 text-slate-950 shadow-[0_0_40px_rgba(16,185,129,0.5)]'
                : me?.holding
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 border-2 border-slate-600 text-white'
          }`}
        >
          {me?.failed
            ? 'FALSE START!'
            : me?.reactionMs !== null
              ? `${me?.reactionMs}ms ✓`
              : view.phase === 'go'
                ? 'RELEASE NOW!'
                : me?.holding
                  ? 'KEEP HOLDING…'
                  : 'PRESS & HOLD!'}
        </button>
      )}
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
  tagline: 'F1 5-lamp hold-and-release reaction duel — don’t false-start!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Press & HOLD your button (or Space). 5 red lamps ignite every 0.65s.',
    'After a random delay (0.9s–3.4s), LIGHTS OUT — release fastest to score ms!',
    'Releasing early triggers a FALSE START (0 pts). 3 rounds total!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🚦',
  accentColor: '#F43F5E',
  defaultConfig: {},
  createInitialState: (players) => createInitialTrafficState(players),
  reduce: (s, a, id) => reduceTraffic(s, a, id),
  projectForPlayer: projectTraffic,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getTrafficBotAction,
  getBotMove: (s, id) => getTrafficBotAction(s, id, 'normal'),
  renderBoard: TrafficBoard,
};
