import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SOS_CONFIG,
  createInitialSosState,
  reduceSos,
  type SosAction,
  type SosConfig,
  type SosSize,
  type SosState,
} from './logic';

const SosSettings: React.FC<GameSettingsProps<SosConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-1.5">
    <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Grid Size</div>
    <div className="flex gap-2">
      {([5, 7, 9] as SosSize[]).map((sz) => (
        <button
          key={sz}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ size: sz })}
          className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
            config.size === sz
              ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-700 bg-slate-900/60 text-slate-400'
          }`}
        >
          {sz}×{sz}
        </button>
      ))}
    </div>
  </div>
);

const SosBoard: React.FC<GameBoardProps<SosState, SosAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [letter, setLetter] = useState<'S' | 'O'>('S');
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  const cellHighlight = new Map<string, string>();
  for (const line of view.lines) {
    const owner = playerMap.get(line.ownerId);
    if (!owner) continue;
    for (const [r, c] of line.cells) {
      cellHighlight.set(`${r},${c}`, owner.color);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="w-full rounded-2xl border px-3.5 py-2 text-xs font-bold text-center"
        style={{
          borderColor: `${active?.color || '#22D3EE'}66`,
          backgroundColor: `${active?.color || '#22D3EE'}14`,
          color: active?.color || '#22D3EE',
        }}
      >
        {isMyTurn ? `YOUR TURN — Place an "${letter}"` : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="max-w-[74px] truncate text-slate-200">{p.nickname}</span>
            <span className="font-mono font-black text-white">{p.score}</span>
          </div>
        ))}
      </div>

      {isMyTurn && (
        <div className="flex gap-2 w-48">
          {(['S', 'O'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setLetter(ch)}
              className={`flex-1 rounded-xl border py-2 text-lg font-black transition cursor-pointer ${
                letter === ch
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.25)]'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      <div className="glass-panel rounded-2xl p-2 w-full">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${view.size}, minmax(0, 1fr))` }}
        >
          {view.grid.map((row, r) =>
            row.map((val, c) => {
              const color = cellHighlight.get(`${r},${c}`);
              const open = isMyTurn && val === null;
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!open}
                  onClick={() => dispatch({ type: 'PLACE', r, c, letter })}
                  className={`aspect-square rounded-lg border flex items-center justify-center font-black transition ${
                    view.size >= 9 ? 'text-xs' : view.size === 7 ? 'text-sm' : 'text-lg'
                  } ${
                    open
                      ? 'border-slate-700 bg-slate-900/70 hover:border-cyan-400/60 cursor-pointer active:scale-95'
                      : 'border-slate-800 bg-slate-900/50 cursor-default'
                  }`}
                  style={
                    color
                      ? { backgroundColor: `${color}28`, borderColor: `${color}aa`, color }
                      : { color: '#F1F5F9' }
                  }
                >
                  {val ?? ''}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const sosPlugin: GamePlugin<SosState, SosState, SosAction, SosConfig> = {
  id: 'sos',
  name: 'SOS',
  tagline: 'Classic notebook S-O-S duels with combo extra turns',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'On your turn, place either an S or an O in any empty cell.',
    'Forming S-O-S horizontally, vertically, or diagonally scores +1 and grants another turn.',
    'Highest score when the grid fills wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🔤',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_SOS_CONFIG,
  createInitialState: createInitialSosState,
  reduce: (s, a, id) => reduceSos(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const empties: SosAction[] = [];
    for (let r = 0; r < s.size; r++) {
      for (let c = 0; c < s.size; c++) {
        if (s.grid[r][c] === null) {
          empties.push({ type: 'PLACE', r, c, letter: 'S' });
          empties.push({ type: 'PLACE', r, c, letter: 'O' });
        }
      }
    }
    for (const act of empties) {
      const res = reduceSos(s, act, botId);
      if (res.state.players[s.currentTurnIndex].score > s.players[s.currentTurnIndex].score) {
        return act;
      }
    }
    return empties.length > 0 ? empties[Math.floor(Math.random() * empties.length)] : null;
  },
  getAutoMove: (s, id) => sosPlugin.getBotMove!(s, id),
  renderBoard: SosBoard,
  renderSettings: SosSettings,
};
