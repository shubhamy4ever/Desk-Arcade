import type { GameLogEntry } from '../../types/protocol';
import type { GamePlugin } from '../types';
import {
  DEFAULT_CHAIN_CONFIG,
  createInitialChainState,
  projectChainReaction,
  reduceChainReaction,
  type ChainReactionAction,
  type ChainReactionConfig,
  type ChainReactionPublicView,
  type ChainReactionState,
  type ExplosionWave,
} from './logic';
import { ChainReactionBoard } from './ChainReactionBoard';
import { ChainReactionSettings } from './ChainReactionSettings';

export const chainReactionPlugin: GamePlugin<
  ChainReactionState,
  ChainReactionPublicView,
  ChainReactionAction,
  ChainReactionConfig
> = {
  id: 'chain-reaction',
  name: 'Chain Reaction',
  tagline: 'Overload orbs & wipe the board in explosive cascades',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Tap any empty cell or your own cell to place +1 orb.',
    'Corner cells explode at 2 orbs, edges at 3, interior cells at 4.',
    'Explosions convert neighbouring orbs to your colour and cascade.',
    'Once everyone takes 1 turn, players reduced to 0 orbs are eliminated.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '💥',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_CHAIN_CONFIG,
  createInitialState: createInitialChainState,
  reduce: (state, action, senderPlayerId) =>
    reduceChainReaction(state, action, senderPlayerId),
  projectForPlayer: projectChainReaction,
  getWinnerId: (state) => state.winnerId,
  getCurrentTurnPlayerId: (state) =>
    state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
  getBotMove: (state, botPlayerId) => {
    const active = state.players[state.currentTurnIndex];
    if (!active || active.id !== botPlayerId || state.winnerId) return null;
    const legal: Array<{ r: number; c: number; score: number }> = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (cell.ownerId === null || cell.ownerId === botPlayerId) {
          const isCorner = (r === 0 || r === state.rows - 1) && (c === 0 || c === state.cols - 1);
          const isEdge = r === 0 || r === state.rows - 1 || c === 0 || c === state.cols - 1;
          const bonus = cell.ownerId === botPlayerId ? 2 : isCorner ? 3 : isEdge ? 1 : 0;
          legal.push({ r, c, score: bonus + cell.count });
        }
      }
    }
    if (legal.length === 0) return null;
    legal.sort((a, b) => b.score - a.score);
    const pick = legal[Math.floor(Math.random() * Math.min(3, legal.length))];
    return { type: 'PLACE_ORB', r: pick.r, c: pick.c };
  },
  getAutoMove: (state, playerId) => {
    const active = state.players[state.currentTurnIndex];
    if (!active || active.id !== playerId || state.winnerId) return null;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (cell.ownerId === null || cell.ownerId === playerId) {
          return { type: 'PLACE_ORB', r, c };
        }
      }
    }
    return null;
  },
  getRankings: (state) => {
    const counts = new Map<string, number>();
    for (const p of state.players) counts.set(p.id, 0);
    for (const row of state.grid) {
      for (const cell of row) {
        if (cell.ownerId) counts.set(cell.ownerId, (counts.get(cell.ownerId) ?? 0) + cell.count);
      }
    }
    return [...state.players]
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
      .map((p) => p.id);
  },
  describeAction: (_prev, action, next) => {
    if (action.type === 'PLACE_ORB') {
      if (next.winnerId) return { verb: 'wiped the board!', tone: 'good' };
      // Let formatLog's CHAIN_WAVES / ORB_PLACED entries supply exact wave counts cleanly.
      return null;
    }
    return null;
  },
  formatLog: (events, state) => {
    const entries: GameLogEntry[] = [];
    const byId = new Map(state.players.map((p) => [p.id, p]));
    for (const evt of events) {
      if (evt.type === 'ORB_PLACED') {
        const p = evt.payload as { playerId?: string; r?: number; c?: number } | undefined;
        const actor = p?.playerId ? byId.get(p.playerId) : undefined;
        entries.push({
          id: `log_${evt.id}`,
          text: `${actor?.nickname ?? 'Player'} placed orb at (${(p?.r ?? 0) + 1}, ${(p?.c ?? 0) + 1})`,
          tone: 'neutral',
          actorName: actor?.nickname,
          actorColor: actor?.color,
          timestamp: evt.timestamp,
        });
      } else if (evt.type === 'CHAIN_WAVES') {
        const p = evt.payload as { playerId?: string; waves?: ExplosionWave[] } | undefined;
        const actor = p?.playerId ? byId.get(p.playerId) : undefined;
        const count = p?.waves?.length ?? 1;
        entries.push({
          id: `log_${evt.id}`,
          text: `${actor?.nickname ?? 'Player'} triggered a ${count}-wave explosion!`,
          tone: count >= 3 ? 'warning' : 'info',
          actorName: actor?.nickname,
          actorColor: actor?.color,
          timestamp: evt.timestamp,
        });
      }
    }
    return entries;
  },
  renderBoard: ChainReactionBoard,
  renderSettings: ChainReactionSettings,
};

