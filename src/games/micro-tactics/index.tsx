import React, { useState } from 'react';
import { getOrthoNeighbors } from '../../engines/grid/helpers';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  MT_MAX_ROUNDS,
  MT_SIZE,
  createInitialMicroTacticsState,
  reduceMicroTactics,
  type MicroTacticsAction,
  type MicroTacticsState,
} from './logic';

const MicroTacticsBoard: React.FC<GameBoardProps<MicroTacticsState, MicroTacticsAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const playerMap = new Map(view.players.map((p) => [p.id, p]));
  const active = view.players[view.currentTurnIndex];
  const me = playerMap.get(myPlayerId);
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;
  const selectedUnit = view.units.find((u) => u.id === selectedUnitId && u.ownerId === myPlayerId);
  const adjTargets =
    isMyTurn && selectedUnit && !selectedUnit.moved
      ? getOrthoNeighbors(MT_SIZE, MT_SIZE, selectedUnit.r, selectedUnit.c)
      : [];
  const adjSet = new Set(adjTargets.map((a) => `${a.r},${a.c}`));

  const handleTile = (r: number, c: number) => {
    if (!isMyTurn) return;
    if (selectedUnit && adjSet.has(`${r},${c}`)) {
      const unitHere = view.units.find((u) => u.r === r && u.c === c);
      if (!unitHere || unitHere.ownerId !== myPlayerId) {
        dispatch({ type: 'MOVE_OR_ATTACK', unitId: selectedUnit.id, toR: r, toC: c });
        setSelectedUnitId(null);
        return;
      }
    }
    const mine = view.units.find((u) => u.r === r && u.c === c && u.ownerId === myPlayerId);
    setSelectedUnitId(mine && !mine.moved ? mine.id : null);
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div
        className="w-full rounded-2xl border px-3.5 py-2 flex items-center justify-between text-xs font-bold"
        style={{
          borderColor: `${active?.color || '#A3E635'}66`,
          backgroundColor: `${active?.color || '#A3E635'}14`,
          color: active?.color || '#A3E635',
        }}
      >
        <span>
          {isMyTurn ? 'YOUR TURN — Move, Attack or Spawn' : `${active?.emoji ?? ''} ${active?.nickname ?? ''}'s turn`}
        </span>
        <span className="font-mono text-slate-300">R{view.round}/{MT_MAX_ROUNDS}</span>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="max-w-[70px] truncate text-slate-200">{p.nickname}</span>
            <span className="font-mono text-amber-300">⭐{p.stars}</span>
            <span className="font-mono text-cyan-300">💰{p.coins}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-2 w-full">
        <div className="grid grid-cols-6 gap-1.5">
          {Array.from({ length: MT_SIZE }, (_, r) =>
            Array.from({ length: MT_SIZE }, (_, c) => {
              const unit = view.units.find((u) => u.r === r && u.c === c);
              const owner = unit ? playerMap.get(unit.ownerId) : null;
              const hq = view.hqs.find((h) => h.r === r && h.c === c);
              const hqOwner = hq ? playerMap.get(hq.ownerId) : null;
              const hasStar = view.stars[r][c];
              const isAdj = adjSet.has(`${r},${c}`) && (!unit || unit.ownerId !== myPlayerId);
              const isSel = selectedUnit?.r === r && selectedUnit?.c === c;
              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  onClick={() => handleTile(r, c)}
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center relative transition cursor-pointer ${
                    isSel
                      ? 'border-cyan-400 bg-cyan-500/25'
                      : isAdj
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-slate-800 bg-slate-900/70'
                  }`}
                  style={
                    hqOwner && !unit
                      ? { borderColor: `${hqOwner.color}88`, backgroundColor: `${hqOwner.color}18` }
                      : undefined
                  }
                >
                  {unit && owner ? (
                    <>
                      <span
                        className={`text-base leading-none ${unit.moved ? 'opacity-45' : ''}`}
                      >
                        {owner.emoji}
                      </span>
                      <span className="text-[9px] font-mono font-bold text-white">
                        {unit.hp}hp
                      </span>
                    </>
                  ) : hasStar ? (
                    <span className="text-base">⭐</span>
                  ) : hq ? (
                    <span className="text-sm opacity-75">🏰</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      {isMyTurn && (
        <div className="flex gap-2 w-full">
          <button
            type="button"
            disabled={(me?.coins ?? 0) < 2}
            onClick={() => dispatch({ type: 'SPAWN' })}
            className="flex-1 rounded-xl border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-35 py-2.5 text-xs font-bold text-amber-200 cursor-pointer disabled:cursor-not-allowed"
          >
            Spawn Unit (2💰)
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedUnitId(null);
              dispatch({ type: 'END_TURN' });
            }}
            className="flex-1 rounded-xl bg-lime-400 hover:bg-lime-300 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
          >
            End Turn
          </button>
        </div>
      )}
    </div>
  );
};

export const microTacticsPlugin: GamePlugin<
  MicroTacticsState,
  MicroTacticsState,
  MicroTacticsAction,
  Record<string, never>
> = {
  id: 'micro-tactics',
  name: 'Micro-Tactics',
  tagline: '6×6 Polytopia-style skirmish — grab stars, spawn units, rush enemy HQ',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Move or attack 1 orthogonal tile per unit each turn (4 HP, 2 ATK).',
    'Claim ⭐ tiles for +1 Star and +2 Coins. Spend 2 Coins to spawn on an open HQ.',
    'Capture an enemy HQ (🏰) OR lead on Stars after Round 12 to win.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '⚔️',
  accentColor: '#A3E635',
  defaultConfig: {},
  createInitialState: (players) => createInitialMicroTacticsState(players),
  reduce: (s, a, id) => reduceMicroTactics(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    if (s.winnerId || s.players[s.currentTurnIndex]?.id !== botId) return null;
    const me = s.players.find((p) => p.id === botId);
    const hq = s.hqs.find((h) => h.ownerId === botId);
    if (me && hq && me.coins >= 2 && !s.units.some((u) => u.r === hq.r && u.c === hq.c)) {
      return { type: 'SPAWN' };
    }
    const movable = s.units.filter((u) => u.ownerId === botId && !u.moved);
    if (movable.length > 0) {
      const u = movable[0];
      const adj = getOrthoNeighbors(MT_SIZE, MT_SIZE, u.r, u.c).filter(
        (a) => !s.units.some((other) => other.r === a.r && other.c === a.c && other.ownerId === botId)
      );
      if (adj.length > 0) {
        return { type: 'MOVE_OR_ATTACK', unitId: u.id, toR: adj[0].r, toC: adj[0].c };
      }
    }
    return { type: 'END_TURN' };
  },
  getAutoMove: () => ({ type: 'END_TURN' }),
  renderBoard: MicroTacticsBoard,
};
