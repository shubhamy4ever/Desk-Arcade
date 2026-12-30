import { getOrthoNeighbors } from '../../engines/grid/helpers';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export const MT_SIZE = 6;
export const MT_MAX_ROUNDS = 12;

export interface MicroUnit {
  id: string;
  ownerId: string;
  r: number;
  c: number;
  hp: number;
  atk: number;
  moved: boolean;
}

export interface MicroTacticsState {
  stars: boolean[][];
  hqs: Array<{ ownerId: string; r: number; c: number }>;
  units: MicroUnit[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; coins: number; stars: number }>;
  currentTurnIndex: number;
  round: number;
  winnerId: string | null;
  seq: number;
}

export type MicroTacticsAction =
  | { type: 'SPAWN' }
  | { type: 'MOVE_OR_ATTACK'; unitId: string; toR: number; toC: number }
  | { type: 'END_TURN' };

export function createInitialMicroTacticsState(roomPlayers: RoomPlayer[]): MicroTacticsState {
  const active = roomPlayers.slice(0, 4);
  const corners: Array<[number, number]> = [
    [0, 0],
    [MT_SIZE - 1, MT_SIZE - 1],
    [0, MT_SIZE - 1],
    [MT_SIZE - 1, 0],
  ];
  const stars = Array.from({ length: MT_SIZE }, () => Array<boolean>(MT_SIZE).fill(false));
  stars[2][2] = true;
  stars[2][3] = true;
  stars[3][2] = true;
  stars[3][3] = true;
  stars[1][3] = true;
  stars[4][2] = true;

  const hqs: MicroTacticsState['hqs'] = [];
  const units: MicroUnit[] = [];

  active.forEach((p, i) => {
    const [r, c] = corners[i];
    hqs.push({ ownerId: p.playerId, r, c });
    units.push({
      id: `u_${i}_0`,
      ownerId: p.playerId,
      r,
      c,
      hp: 4,
      atk: 2,
      moved: false,
    });
  });

  return {
    stars,
    hqs,
    units,
    players: active.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      coins: 2,
      stars: 0,
    })),
    currentTurnIndex: 0,
    round: 1,
    winnerId: null,
    seq: 0,
  };
}

export function reduceMicroTactics(
  state: MicroTacticsState,
  action: MicroTacticsAction,
  senderPlayerId: string,
  now = Date.now()
): { state: MicroTacticsState; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'SPAWN') {
    if (active.coins < 2) return { state, error: 'Need 2 coins to spawn a unit.' };
    const hq = state.hqs.find((h) => h.ownerId === senderPlayerId);
    if (!hq) return { state, error: 'HQ lost.' };
    const occupied = state.units.some((u) => u.r === hq.r && u.c === hq.c);
    if (occupied) return { state, error: 'Move the unit off your HQ first.' };
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        players: state.players.map((p, i) =>
          i === pIdx ? { ...p, coins: p.coins - 2 } : p
        ),
        units: [
          ...state.units,
          { id: `u_${seq}`, ownerId: senderPlayerId, r: hq.r, c: hq.c, hp: 4, atk: 2, moved: false },
        ],
        seq,
      },
      events: [
        { id: `mt_spawn_${seq}_${now}`, type: 'MT_SPAWN', payload: { playerId: senderPlayerId }, timestamp: now },
      ],
    };
  }

  if (action.type === 'MOVE_OR_ATTACK') {
    const unit = state.units.find((u) => u.id === action.unitId && u.ownerId === senderPlayerId);
    if (!unit) return { state, error: 'Select your unit.' };
    if (unit.moved) return { state, error: 'Unit already acted this turn.' };
    const adj = getOrthoNeighbors(MT_SIZE, MT_SIZE, unit.r, unit.c);
    if (!adj.some((a) => a.r === action.toR && a.c === action.toC)) {
      return { state, error: 'Units move or attack 1 orthogonal tile.' };
    }

    const defender = state.units.find((u) => u.r === action.toR && u.c === action.toC);
    if (defender && defender.ownerId === senderPlayerId) {
      return { state, error: 'Tile occupied by your own unit.' };
    }

    let units = state.units.map((u) => ({ ...u }));
    const stars = state.stars.map((r) => [...r]);
    const players = state.players.map((p) => ({ ...p }));
    const seq = state.seq + 1;

    if (defender) {
      const defIdx = units.findIndex((u) => u.id === defender.id);
      const atkIdx = units.findIndex((u) => u.id === unit.id);
      units[defIdx].hp -= units[atkIdx].atk;
      units[atkIdx].moved = true;
      if (units[defIdx].hp <= 0) {
        units = units.filter((u) => u.id !== defender.id);
        units[units.findIndex((u) => u.id === unit.id)].r = action.toR;
        units[units.findIndex((u) => u.id === unit.id)].c = action.toC;
        players[pIdx].coins += 1;
      }
    } else {
      const atkIdx = units.findIndex((u) => u.id === unit.id);
      units[atkIdx].r = action.toR;
      units[atkIdx].c = action.toC;
      units[atkIdx].moved = true;
    }

    // Collect star if standing on one
    const movedUnit = units.find((u) => u.id === unit.id);
    if (movedUnit && stars[movedUnit.r][movedUnit.c]) {
      stars[movedUnit.r][movedUnit.c] = false;
      players[pIdx].stars += 1;
      players[pIdx].coins += 2;
    }

    // Check enemy HQ capture
    let winnerId: string | null = null;
    if (movedUnit) {
      const capturedEnemyHq = state.hqs.find(
        (h) => h.ownerId !== senderPlayerId && h.r === movedUnit.r && h.c === movedUnit.c
      );
      if (capturedEnemyHq) winnerId = senderPlayerId;
    }

    return {
      state: { ...state, units, stars, players, winnerId, seq },
      events: [
        {
          id: `mt_act_${seq}_${now}`,
          type: defender ? 'MT_ATTACK' : 'MT_MOVE',
          payload: { playerId: senderPlayerId },
          timestamp: now,
        },
      ],
    };
  }

  // END_TURN
  const nextTurnIndex = (pIdx + 1) % state.players.length;
  const wrapped = nextTurnIndex === 0;
  const nextRound = wrapped ? state.round + 1 : state.round;
  const players = state.players.map((p, i) =>
    i === nextTurnIndex ? { ...p, coins: p.coins + 1 } : p
  );
  const units = state.units.map((u) => ({ ...u, moved: false }));
  const winnerId =
    nextRound > MT_MAX_ROUNDS
      ? [...players].sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0]?.id ?? null
      : null;

  const seq = state.seq + 1;
  return {
    state: { ...state, players, units, currentTurnIndex: nextTurnIndex, round: nextRound, winnerId, seq },
    events: [
      { id: `mt_end_${seq}_${now}`, type: 'MT_END_TURN', payload: { playerId: senderPlayerId }, timestamp: now },
    ],
  };
}

