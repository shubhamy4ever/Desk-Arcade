import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_JENGA_CONFIG,
  blockPullRisk,
  createInitialJengaState,
  formatJengaLog,
  getJengaBotMove,
  reduceJenga,
  type JengaAction,
  type JengaConfig,
  type JengaState,
} from './logic';

const JengaSettings: React.FC<GameSettingsProps<JengaConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300 font-semibold">Tower Height</span>
    <div className="flex gap-1">
      {([12, 14, 16] as const).map((layers) => (
        <button
          key={layers}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ layers })}
          className={`rounded-lg border px-2.5 py-1 font-bold ${
            config.layers === layers
              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {layers} lvls
        </button>
      ))}
    </div>
  </div>
);

const JengaBoard: React.FC<GameBoardProps<JengaState, JengaAction>> = ({ view, myPlayerId, dispatch }) => {
  const [pullStyle, setPullStyle] = useState<'steady' | 'quick'>('steady');
  const current = view.players[view.currentTurnIndex];
  const isMyTurn = !view.crashedById && current?.id === myPlayerId;
  const tiltDeg = view.crashedById ? 28 : (view.wobble / 100) * 8 * (view.seq % 2 === 0 ? 1 : -1);

  const displayedLayers = [...view.layers].reverse();

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl px-3.5 py-2 text-center text-xs font-bold text-amber-200">
        {view.lastBanner}
      </div>

      {/* Wobble Meter */}
      <div className="glass-panel rounded-2xl p-2.5 space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold uppercase tracking-wider text-slate-400">Tower Wobble</span>
          <span
            className={`font-mono font-black ${
              view.wobble >= 75 ? 'text-rose-400' : view.wobble >= 45 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {view.wobble}%
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full w-full origin-left transition-transform duration-300"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, view.wobble / 100))})`,
              background:
                view.wobble >= 75
                  ? '#FB7185'
                  : view.wobble >= 45
                    ? '#FBBF24'
                    : '#34D399',
            }}
          />
        </div>
      </div>

      {/* Pull Style Toggle */}
      <div className="flex gap-2">
        {(['steady', 'quick'] as const).map((style) => (
          <button
            key={style}
            type="button"
            onClick={() => setPullStyle(style)}
            className={`flex-1 rounded-xl border py-1.5 text-xs font-bold cursor-pointer ${
              pullStyle === style
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-800 bg-slate-900/60 text-slate-400'
            }`}
          >
            {style === 'steady' ? '🧘 Steady Pull' : '⚡ Quick Pull'}
          </button>
        ))}
      </div>

      {/* Stacked Tower */}
      <div
        className="glass-panel rounded-3xl p-4 flex flex-col gap-1 items-center transition-transform duration-500 origin-bottom"
        style={{ transform: `rotate(${tiltDeg}deg)` }}
      >
        {displayedLayers.map((layer) => {
          const isTop = layer.index === view.layers.length - 1;
          const isOdd = layer.index % 2 === 1;
          return (
            <div
              key={layer.index}
              className={`w-full max-w-[260px] flex items-center gap-1 ${isOdd ? 'px-2' : ''}`}
            >
              <span className="w-5 text-[9px] font-mono text-slate-500 text-right">
                {layer.index + 1}
              </span>
              <div className="flex-1 grid grid-cols-3 gap-1">
                {([0, 1, 2] as const).map((slot) => {
                  const present = layer.blocks[slot];
                  if (!present) {
                    return <div key={slot} className="min-h-[34px] sm:min-h-[36px] rounded-md bg-slate-950/30 border border-dashed border-slate-800/60" />;
                  }
                  const risk = isTop ? 100 : blockPullRisk(view.layers, layer.index, slot);
                  const canPull = isMyTurn && !isTop;
                  const blockColor = isTop
                    ? 'bg-slate-600/80 border-slate-500/60'
                    : risk >= 30
                      ? 'bg-rose-500/35 border-rose-400/70'
                      : risk >= 18
                        ? 'bg-amber-500/35 border-amber-400/70'
                        : 'bg-emerald-500/30 border-emerald-400/60';
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!canPull}
                      title={isTop ? 'Top layer locked' : `Estimated risk +${risk}%`}
                      onClick={() => dispatch({ type: 'PULL_BLOCK', layer: layer.index, slot, style: pullStyle })}
                      className={`min-h-[34px] sm:min-h-[36px] rounded-md border transition ${blockColor} ${
                        canPull ? 'hover:brightness-125 active:scale-95 cursor-pointer' : 'cursor-default'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="w-full max-w-[260px] h-2 rounded-full bg-slate-700/80 mt-1" />
      </div>

      {/* Legend + Player Strip */}
      <div className="flex items-center justify-center gap-3 text-[10px] text-slate-400">
        <span>🟢 Safe</span>
        <span>🟡 Snug</span>
        <span>🔴 Load-bearing</span>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p, idx) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
              idx === view.currentTurnIndex && !view.crashedById
                ? 'bg-slate-800'
                : 'border-slate-800 bg-slate-900/50'
            }`}
            style={{
              borderColor: idx === view.currentTurnIndex && !view.crashedById ? p.color : undefined,
              color: p.color,
            }}
          >
            {p.emoji} {p.nickname} · {p.pulls}
          </div>
        ))}
      </div>
    </div>
  );
};

export const jengaPlugin: GamePlugin<JengaState, JengaState, JengaAction, JengaConfig> = {
  id: 'jenga',
  name: 'Jenga Tower',
  tagline: 'Pull blocks without tipping the wobble meter to 100%',
  category: 'physics',
  playStyle: 'silent',
  rulesSummary: [
    'Tap any green/yellow/red block below the top layer to pull it.',
    'Lower layers and edge blocks add more Wobble to the tower.',
    'Choose Steady Pull for safety or Quick Pull for extra risk.',
    'Whoever pushes Wobble to 100% crashes the tower!',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🧱',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_JENGA_CONFIG,
  createInitialState: (players, config) => createInitialJengaState(players, config),
  reduce: (s, a, id) => reduceJenga(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId || s.crashedById ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: getJengaBotMove,
  getAutoMove: getJengaBotMove,
  formatLog: (events) => formatJengaLog(events),
  renderBoard: JengaBoard,
  renderSettings: JengaSettings,
};

