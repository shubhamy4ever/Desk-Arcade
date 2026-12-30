import React from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_FLOOD_CONFIG,
  FLOOD_PALETTE,
  createInitialFloodState,
  formatFloodLog,
  reduceColourFlood,
  type ColourFloodAction,
  type ColourFloodConfig,
  type ColourFloodState,
} from './logic';

const FloodSettings: React.FC<GameSettingsProps<ColourFloodConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-1.5">
    <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Grid Size</div>
    <div className="flex gap-2">
      {([12, 16] as const).map((sz) => (
        <button
          key={sz}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ size: sz })}
          className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
            config.size === sz
              ? 'border-purple-400/70 bg-purple-500/15 text-purple-200'
              : 'border-slate-700 bg-slate-900/60 text-slate-400'
          }`}
        >
          {sz}×{sz}
        </button>
      ))}
    </div>
  </div>
);

const FloodBoard: React.FC<GameBoardProps<ColourFloodState, ColourFloodAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const taken = new Set(view.players.map((p) => p.heldColor));

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="w-full rounded-2xl border px-3.5 py-2 text-xs font-bold text-center"
        style={{
          borderColor: `${active?.color || '#A855F7'}66`,
          backgroundColor: `${active?.color || '#A855F7'}14`,
          color: active?.color || '#A855F7',
        }}
      >
        {isMyTurn ? 'YOUR TURN — Pick a colour to flood!' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs"
          >
            <span
              className="h-3 w-3 rounded-sm border border-white/30"
              style={{ backgroundColor: FLOOD_PALETTE[p.heldColor] }}
            />
            <span className="max-w-[74px] truncate text-slate-200">{p.nickname}</span>
            <span className="font-mono font-black text-white">{p.ownedCount}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full">
        <div
          className="grid gap-[1px]"
          style={{ gridTemplateColumns: `repeat(${view.size}, minmax(0, 1fr))` }}
        >
          {view.colors.map((row, r) =>
            row.map((cIdx, c) => (
              <div
                key={`${r},${c}`}
                className="aspect-square rounded-[2px] transition-colors duration-150"
                style={{
                  backgroundColor: FLOOD_PALETTE[cIdx],
                  opacity: view.owners[r][c] ? 1 : 0.72,
                }}
              />
            ))
          )}
        </div>
      </div>

      <div className="grid grid-cols-6 gap-2 w-full">
        {FLOOD_PALETTE.map((hex, i) => {
          const disabled = !isMyTurn || taken.has(i);
          return (
            <button
              key={hex}
              type="button"
              disabled={disabled}
              onClick={() => dispatch({ type: 'PICK_COLOR', colorIndex: i })}
              className={`h-11 rounded-xl border-2 transition ${
                taken.has(i)
                  ? 'opacity-20 border-transparent cursor-not-allowed'
                  : isMyTurn
                    ? 'border-white/50 hover:scale-105 active:scale-95 cursor-pointer shadow-lg'
                    : 'border-transparent opacity-60 cursor-default'
              }`}
              style={{ backgroundColor: hex }}
              aria-label={`Flood colour ${i + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
};

export const colourFloodPlugin: GamePlugin<
  ColourFloodState,
  ColourFloodState,
  ColourFloodAction,
  ColourFloodConfig
> = {
  id: 'colour-flood',
  name: 'Colour Flood Wars',
  tagline: 'Expand from opposite corners by absorbing matching neon tiles',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Start in opposite corners of a 6-colour 12×12 or 16×16 board.',
    'Pick any colour not currently held by a player to flood-absorb adjacent matching tiles.',
    'Claim the majority of the board to win.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🎨',
  accentColor: '#A855F7',
  defaultConfig: DEFAULT_FLOOD_CONFIG,
  createInitialState: createInitialFloodState,
  reduce: (s, a, id) => reduceColourFlood(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const taken = new Set(s.players.map((p) => p.heldColor));
    let bestColor = -1;
    let bestGain = -1;
    for (let c = 0; c < FLOOD_PALETTE.length; c++) {
      if (taken.has(c)) continue;
      const res = reduceColourFlood(s, { type: 'PICK_COLOR', colorIndex: c }, botId);
      const gain = res.state.players[s.currentTurnIndex].ownedCount;
      if (gain > bestGain) {
        bestGain = gain;
        bestColor = c;
      }
    }
    return bestColor >= 0 ? { type: 'PICK_COLOR', colorIndex: bestColor } : null;
  },
  getAutoMove: (s, id) => colourFloodPlugin.getBotMove!(s, id),
  formatLog: formatFloodLog,
  renderBoard: FloodBoard,
  renderSettings: FloodSettings,
};
