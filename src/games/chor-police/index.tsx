import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  MAP_EDGES,
  MAP_NODES,
  createInitialChorPoliceState,
  projectChorPolice,
  reduceChorPolice,
  type ChorPoliceAction,
  type ChorPoliceState,
} from './logic';

const EDGE_COLOR = { taxi: '#FBBF24', bus: '#38BDF8', metro: '#F43F5E' };

const ChorPoliceBoard: React.FC<GameBoardProps<ReturnType<typeof projectChorPolice>, ChorPoliceAction>> = ({ view, myPlayerId, dispatch }) => {
  const me = view.players.find((p) => p.id === myPlayerId);
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;
  const routes = isMyTurn && me?.node ? MAP_EDGES[me.node] || [] : [];

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-3 flex items-center justify-between text-xs">
        <span className="font-bold" style={{ color: view.myRole === 'chor' ? '#F43F5E' : '#38BDF8' }}>
          You are {view.myRole.toUpperCase()}
        </span>
        <span className="font-mono text-slate-400">R{view.round}/{view.maxRounds}</span>
      </div>

      <div className="glass-panel rounded-2xl p-2">
        <svg viewBox="0 0 360 235" className="w-full">
          {Object.entries(MAP_EDGES).map(([fromStr, list]) => {
            const from = MAP_NODES[Number(fromStr)];
            return list.map((edge, idx) => {
              if (Number(fromStr) > edge.to) return null;
              const to = MAP_NODES[edge.to];
              return (
                <line key={`${fromStr}_${edge.to}_${idx}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={EDGE_COLOR[edge.kind]} strokeWidth={2.5} opacity={0.65} />
              );
            });
          })}
          {Object.entries(MAP_NODES).map(([idStr, node]) => {
            const nid = Number(idStr);
            const here = view.players.filter((p) => p.node === nid);
            return (
              <g key={nid}>
                <circle cx={node.x} cy={node.y} r={18} fill="#0F172A" stroke="#64748B" strokeWidth={2} />
                <text x={node.x} y={node.y + 4} textAnchor="middle" fill="#E2E8F0" fontSize="11" fontWeight="bold">
                  {nid}
                </text>
                {here.length > 0 && (
                  <text x={node.x} y={node.y - 22} textAnchor="middle" fontSize="12">
                    {here.map((p) => p.emoji).join('')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {isMyTurn ? (
        <div className="grid grid-cols-2 gap-1.5">
          {routes.map((rt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => dispatch({ type: 'MOVE', toNode: rt.to, kind: rt.kind })}
              className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 py-2 text-xs font-bold text-slate-100 cursor-pointer"
            >
              → {MAP_NODES[rt.to].name} ({rt.kind})
            </button>
          ))}
        </div>
      ) : (
        <div className="text-center text-xs text-slate-400">Waiting for {active?.nickname}...</div>
      )}

      {view.chorHistory.length > 0 && (
        <div className="text-[11px] text-slate-400 flex flex-wrap gap-1 justify-center">
          {view.chorHistory.slice(-6).map((h, i) => (
            <span key={i} className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5">
              R{h.round}: {h.transport}{h.revealedNode ? ` @${h.revealedNode}` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export const chorPolicePlugin: GamePlugin<ChorPoliceState, ReturnType<typeof projectChorPolice>, ChorPoliceAction, Record<string, never>> = {
  id: 'chor-police',
  name: 'Chor–Police (Scotland Yard)',
  tagline: 'Silent transit chase — Chor surfaces every 3 turns',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Chor moves secretly via Taxi/Bus/Metro; exact location reveals every 3 turns.',
    'Police win if any officer lands on Chor’s node before Round 15.',
  ],
  minPlayers: 3,
  maxPlayers: 5,
  icon: '🚔',
  accentColor: '#38BDF8',
  defaultConfig: {},
  createInitialState: (players) => createInitialChorPoliceState(players),
  reduce: (s, a, id) => reduceChorPolice(s, a, id),
  projectForPlayer: projectChorPolice,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const me = s.players[s.currentTurnIndex];
    if (s.winnerId || !me || me.id !== botId) return null;
    const routes = MAP_EDGES[me.node] || [];
    if (routes.length === 0) return null;
    if (me.role === 'chor') {
      const policeNodes = new Set(s.players.filter((p) => p.role === 'police').map((p) => p.node));
      const safe = routes.filter((rt) => !policeNodes.has(rt.to));
      const pool = safe.length > 0 ? safe : routes;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return { type: 'MOVE', toNode: pick.to, kind: pick.kind };
    }
    // Police move toward last revealed Chor node if known
    const lastRevealed = [...s.chorHistory].reverse().find((h) => h.revealedNode !== null)?.revealedNode;
    const chosen = lastRevealed
      ? routes.find((rt) => rt.to === lastRevealed) ?? routes[Math.floor(Math.random() * routes.length)]
      : routes[Math.floor(Math.random() * routes.length)];
    return { type: 'MOVE', toNode: chosen.to, kind: chosen.kind };
  },
  renderBoard: ChorPoliceBoard,
};

