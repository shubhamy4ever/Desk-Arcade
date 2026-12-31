import React, { useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_CROC_CONFIG,
  createInitialCrocState,
  getCrocBotAction,
  projectCroc,
  reduceCroc,
  type CrocAction,
  type CrocConfig,
  type CrocState,
} from './logic';

const CrocSettings: React.FC<GameSettingsProps<CrocConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Teeth Count</span>
    <div className="flex gap-1">
      {([12, 16] as const).map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ teethCount: n })}
          className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
            config.teethCount === n
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {n} teeth
        </button>
      ))}
    </div>
  </div>
);

const CrocBoard: React.FC<GameBoardProps<ReturnType<typeof projectCroc>, CrocAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [snapFlash, setSnapFlash] = useState(false);
  const turnPlayer = view.players[view.turnIndex];
  const isMyTurn = turnPlayer?.id === myPlayerId && !view.winnerId;
  const cols = view.config.teethCount === 16 ? 8 : 6;

  useEffect(() => {
    if (view.seq === 0) return;
    if (view.lastSnapped) {
      playSfx('explosion');
      setSnapFlash(true);
      const t = setTimeout(() => setSnapFlash(false), 650);
      return () => clearTimeout(t);
    }
    playSfx('tap');
  }, [view.seq, view.lastSnapped]);

  return (
    <div className="flex-1 flex flex-col items-center gap-3 px-3 pb-4 w-full max-w-lg mx-auto">
      <div className="flex flex-wrap gap-1.5 justify-center w-full">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
              idx === view.turnIndex && !view.winnerId
                ? 'bg-slate-800 scale-105'
                : 'bg-slate-900/70 opacity-75'
            } ${p.eliminated ? 'line-through opacity-40' : ''}`}
            style={{ borderColor: idx === view.turnIndex ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname} {'❤️'.repeat(Math.max(0, p.lives))}
          </div>
        ))}
      </div>

      <div
        className={`w-full rounded-2xl border px-3 py-2 text-center text-xs font-black transition ${
          snapFlash
            ? 'border-rose-400 bg-rose-500/30 text-rose-100 scale-105'
            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
        }`}
      >
        {view.lastBanner}
      </div>

      {/* Expressive Crocodile Mouth */}
      <div
        className={`w-full rounded-3xl border-4 border-emerald-500/60 bg-gradient-to-b from-emerald-950 via-rose-950 to-emerald-950 p-4 space-y-4 transition-transform duration-150 ${
          snapFlash ? 'scale-y-75 ring-4 ring-rose-500/60' : ''
        }`}
      >
        <div className="flex items-center justify-center gap-6 text-2xl select-none">
          <span className="h-6 w-8 rounded-full bg-amber-300 border-2 border-slate-950 flex items-center justify-center text-xs font-black text-slate-950">
            ●
          </span>
          <span className="text-3xl">🐊</span>
          <span className="h-6 w-8 rounded-full bg-amber-300 border-2 border-slate-950 flex items-center justify-center text-xs font-black text-slate-950">
            ●
          </span>
        </div>

        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: view.config.teethCount }, (_, idx) => {
            const pressed = view.pressedTeeth.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={!isMyTurn || pressed}
                onClick={() => dispatch({ type: 'PRESS_TOOTH', index: idx })}
                className={`h-14 rounded-b-2xl rounded-t-md border-2 font-mono text-xs font-black transition-all ${
                  pressed
                    ? 'bg-rose-950/60 border-rose-900/40 text-rose-400/50 scale-y-50 translate-y-2'
                    : isMyTurn
                      ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-amber-100 hover:-translate-y-0.5 active:scale-90 cursor-pointer shadow-lg'
                      : 'bg-slate-200/80 border-slate-400 text-slate-600 opacity-80'
                }`}
              >
                {pressed ? '×' : idx + 1}
              </button>
            );
          })}
        </div>

        <div className="text-center text-xs font-bold text-slate-300">
          {view.winnerId
            ? 'Match Complete!'
            : isMyTurn
              ? 'YOUR TURN — Press a tooth!'
              : `Waiting for ${turnPlayer?.nickname}...`}
        </div>
      </div>
    </div>
  );
};

export const crocodileChompPlugin: GamePlugin<
  CrocState,
  ReturnType<typeof projectCroc>,
  CrocAction,
  CrocConfig
> = {
  id: 'crocodile-chomp',
  name: 'Crocodile Chomp',
  tagline: 'Press teeth carefully — one hidden trap tooth snaps the jaws shut!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Host hides 1 secret trap tooth inside the crocodile mouth.',
    'Take turns pressing safe teeth. Hit the trap tooth and lose 1 of 2 lives!',
    'Last player surviving wins.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🐊',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_CROC_CONFIG,
  createInitialState: createInitialCrocState,
  reduce: (s, a, id) => reduceCroc(s, a, id),
  projectForPlayer: projectCroc,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) => (s.winnerId ? null : s.players[s.turnIndex]?.id ?? null),
  getBotAction: getCrocBotAction,
  getBotMove: (s, id) => getCrocBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getCrocBotAction(s, id, 'normal'),
  renderBoard: CrocBoard,
  renderSettings: CrocSettings,
};

