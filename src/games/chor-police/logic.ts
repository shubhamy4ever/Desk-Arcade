import type { RoomPlayer } from '../../types/protocol';

export type Transport = 'taxi' | 'bus' | 'metro';

export interface TransitEdge {
  to: number;
  kind: Transport;
}

export const MAP_NODES: Record<number, { x: number; y: number; name: string }> = {
  1: { x: 60, y: 40, name: 'Station' },
  2: { x: 180, y: 36, name: 'Park' },
  3: { x: 300, y: 45, name: 'Mall' },
  4: { x: 50, y: 120, name: 'Depot' },
  5: { x: 180, y: 115, name: 'Hub' },
  6: { x: 310, y: 120, name: 'Port' },
  7: { x: 80, y: 195, name: 'Market' },
  8: { x: 190, y: 195, name: 'Tower' },
  9: { x: 300, y: 195, name: 'Fort' },
};

export const MAP_EDGES: Record<number, TransitEdge[]> = {
  1: [{ to: 2, kind: 'taxi' }, { to: 4, kind: 'bus' }, { to: 5, kind: 'metro' }],
  2: [{ to: 1, kind: 'taxi' }, { to: 3, kind: 'taxi' }, { to: 5, kind: 'bus' }],
  3: [{ to: 2, kind: 'taxi' }, { to: 6, kind: 'bus' }, { to: 5, kind: 'metro' }],
  4: [{ to: 1, kind: 'bus' }, { to: 5, kind: 'taxi' }, { to: 7, kind: 'taxi' }],
  5: [{ to: 1, kind: 'metro' }, { to: 2, kind: 'bus' }, { to: 3, kind: 'metro' }, { to: 4, kind: 'taxi' }, { to: 6, kind: 'taxi' }, { to: 8, kind: 'bus' }],
  6: [{ to: 3, kind: 'bus' }, { to: 5, kind: 'taxi' }, { to: 9, kind: 'metro' }],
  7: [{ to: 4, kind: 'taxi' }, { to: 8, kind: 'taxi' }],
  8: [{ to: 5, kind: 'bus' }, { to: 7, kind: 'taxi' }, { to: 9, kind: 'taxi' }],
  9: [{ to: 6, kind: 'metro' }, { to: 8, kind: 'taxi' }],
};

export interface ChorPoliceState {
  round: number;
  maxRounds: number;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; role: 'chor' | 'police'; node: number }>;
  currentTurnIndex: number;
  chorHistory: Array<{ round: number; transport: Transport; revealedNode: number | null }>;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type ChorPoliceAction = { type: 'MOVE'; toNode: number; kind: Transport };

export function createInitialChorPoliceState(roomPlayers: RoomPlayer[]): ChorPoliceState {
  const list = roomPlayers.slice(0, 5);
  const startPoliceNodes = [1, 3, 7, 9];
  return {
    round: 1,
    maxRounds: 15,
    players: list.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      role: i === 0 ? 'chor' : 'police',
      node: i === 0 ? 5 : startPoliceNodes[(i - 1) % startPoliceNodes.length],
    })),
    currentTurnIndex: 0,
    chorHistory: [],
    lastBanner: 'Chor moves silently — Police close in!',
    winnerId: null,
    seq: 0,
  };
}

export function reduceChorPolice(
  state: ChorPoliceState,
  action: ChorPoliceAction,
  senderPlayerId: string
): { state: ChorPoliceState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const validEdge = MAP_EDGES[active.node]?.find((e) => e.to === action.toNode && e.kind === action.kind);
  if (!validEdge) return { state, error: 'No matching transit route to that node.' };

  const players = state.players.map((p, i) => (i === pIdx ? { ...p, node: action.toNode } : p));
  const chor = players.find((p) => p.role === 'chor')!;
  const caught = players.some((p) => p.role === 'police' && p.node === chor.node);
  const chorHistory = [...state.chorHistory];
  let round = state.round;

  if (active.role === 'chor') {
    const reveal = round % 3 === 0;
    chorHistory.push({ round, transport: action.kind, revealedNode: reveal ? action.toNode : null });
  }

  const nextIdx = (pIdx + 1) % players.length;
  if (nextIdx === 0) round += 1;
  let winnerId: string | null = null;
  let banner = `${active.nickname} took a ${action.kind}.`;
  if (caught) {
    winnerId = players.find((p) => p.role === 'police')?.id ?? null;
    banner = `🚨 CHOR CAUGHT at ${MAP_NODES[chor.node].name}! Police win!`;
  } else if (round > state.maxRounds) {
    winnerId = chor.id;
    banner = `Chor escaped all ${state.maxRounds} rounds!`;
  }

  return {
    state: { ...state, players, round, chorHistory, currentTurnIndex: winnerId ? pIdx : nextIdx, lastBanner: banner, winnerId, seq: state.seq + 1 },
  };
}

export function projectChorPolice(state: ChorPoliceState, playerId: string) {
  const me = state.players.find((p) => p.id === playerId);
  const isChor = me?.role === 'chor';
  return {
    round: state.round,
    maxRounds: state.maxRounds,
    myRole: me?.role ?? 'police',
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      role: p.role,
      node: p.role === 'police' || isChor || state.winnerId ? p.node : null,
    })),
    chorHistory: state.chorHistory,
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

