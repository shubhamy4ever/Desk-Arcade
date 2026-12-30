import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface BizConfig {
  mode: 'turbo' | 'classic';
  rounds: 20 | 30;
}

export const DEFAULT_BIZ_CONFIG: BizConfig = { mode: 'turbo', rounds: 20 };

export interface BizTile {
  name: string;
  kind: 'go' | 'city' | 'utility' | 'tax' | 'chance' | 'chest' | 'jail' | 'rest';
  price: number;
  rent: number;
}

export const BIZ_BOARD: BizTile[] = [
  { name: 'START', kind: 'go', price: 0, rent: 0 },
  { name: 'Mumbai', kind: 'city', price: 400, rent: 80 },
  { name: 'Chance', kind: 'chance', price: 0, rent: 0 },
  { name: 'Delhi', kind: 'city', price: 360, rent: 72 },
  { name: 'Income Tax', kind: 'tax', price: 0, rent: 150 },
  { name: 'Railways', kind: 'utility', price: 300, rent: 65 },
  { name: 'Bengaluru', kind: 'city', price: 340, rent: 68 },
  { name: 'Chest', kind: 'chest', price: 0, rent: 0 },
  { name: 'Chennai', kind: 'city', price: 280, rent: 56 },
  { name: 'Kochi', kind: 'city', price: 240, rent: 48 },
  { name: 'Jail Visit', kind: 'jail', price: 0, rent: 0 },
  { name: 'Kolkata', kind: 'city', price: 300, rent: 60 },
  { name: 'Electricity', kind: 'utility', price: 260, rent: 55 },
  { name: 'Hyderabad', kind: 'city', price: 320, rent: 64 },
  { name: 'Goa', kind: 'city', price: 280, rent: 56 },
  { name: 'Airport', kind: 'utility', price: 350, rent: 75 },
  { name: 'Pune', kind: 'city', price: 260, rent: 52 },
  { name: 'Rest House', kind: 'rest', price: 0, rent: 0 },
  { name: 'Jaipur', kind: 'city', price: 220, rent: 44 },
  { name: 'Harbour', kind: 'utility', price: 290, rent: 60 },
];

export interface BizPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  pos: number;
  cash: number;
  bankrupt: boolean;
}

export interface BizState {
  config: BizConfig;
  players: BizPlayer[];
  owners: Record<number, string>; // tileIdx -> playerId
  currentTurnIndex: number;
  round: number;
  phase: 'roll' | 'decide' | 'finished';
  lastDice: number | null;
  lastBanner: string | null;
  winnerId: string | null;
  seq: number;
}

export type BizAction =
  | { type: 'ROLL' }
  | { type: 'BUY' }
  | { type: 'SKIP_BUY' }
  | { type: 'SELL_PROP'; tileIndex: number };

export function netWorth(state: BizState, playerId: string): number {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return 0;
  let total = p.cash;
  for (const [idxStr, owner] of Object.entries(state.owners)) {
    if (owner === playerId) total += BIZ_BOARD[Number(idxStr)]?.price ?? 0;
  }
  return total;
}

export function createInitialBizState(
  roomPlayers: RoomPlayer[],
  config: BizConfig = DEFAULT_BIZ_CONFIG,
  rng: () => number = Math.random
): BizState {
  const safe: BizConfig = { ...DEFAULT_BIZ_CONFIG, ...config };
  const players: BizPlayer[] = roomPlayers.slice(0, 6).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    pos: 0,
    cash: safe.mode === 'turbo' ? 1200 : 1500,
    bankrupt: false,
  }));
  const owners: Record<number, string> = {};
  if (safe.mode === 'turbo') {
    const buyable = shuffleCards(
      BIZ_BOARD.map((t, i) => ({ t, i })).filter((x) => x.t.kind === 'city' || x.t.kind === 'utility'),
      rng
    );
    let cursor = 0;
    for (const p of players) {
      for (let k = 0; k < 2 && cursor < buyable.length; k++) {
        owners[buyable[cursor++].i] = p.id;
      }
    }
  }
  return {
    config: safe,
    players,
    owners,
    currentTurnIndex: 0,
    round: 1,
    phase: 'roll',
    lastDice: null,
    lastBanner: 'Business India ready! Roll to travel.',
    winnerId: null,
    seq: 0,
  };
}

function advanceBizTurn(state: BizState, players: BizPlayer[]): { idx: number; round: number; winnerId: string | null } {
  const alive = players.filter((p) => !p.bankrupt);
  if (alive.length <= 1) {
    return { idx: state.currentTurnIndex, round: state.round, winnerId: alive[0]?.id ?? null };
  }
  let idx = state.currentTurnIndex;
  let round = state.round;
  for (let s = 1; s <= players.length; s++) {
    const next = (state.currentTurnIndex + s) % players.length;
    if (next <= state.currentTurnIndex) round += 1;
    if (!players[next].bankrupt) {
      idx = next;
      break;
    }
  }
  if (state.config.mode === 'turbo' && round > state.config.rounds) {
    const sorted = [...alive].sort((a, b) => netWorth({ ...state, players }, b.id) - netWorth({ ...state, players }, a.id));
    return { idx, round, winnerId: sorted[0]?.id ?? null };
  }
  return { idx, round, winnerId: null };
}

export function reduceBiz(
  state: BizState,
  action: BizAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: BizState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'SELL_PROP') {
    if (state.owners[action.tileIndex] !== senderPlayerId) return { state, error: 'Not your property.' };
    const refund = Math.round(BIZ_BOARD[action.tileIndex].price * 0.8);
    const owners = { ...state.owners };
    delete owners[action.tileIndex];
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, cash: p.cash + refund } : p));
    return { state: { ...state, players, owners, lastBanner: `${active.nickname} sold ${BIZ_BOARD[action.tileIndex].name} for ₹${refund}`, seq: state.seq + 1 } };
  }

  if (action.type === 'BUY') {
    if (state.phase !== 'decide') return { state, error: 'Nothing to buy.' };
    const tile = BIZ_BOARD[active.pos];
    if (state.owners[active.pos] || tile.price <= 0) return { state, error: 'Cannot buy this tile.' };
    if (active.cash < tile.price) return { state, error: 'Not enough cash.' };
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, cash: p.cash - tile.price } : p));
    const owners = { ...state.owners, [active.pos]: senderPlayerId };
    const adv = advanceBizTurn({ ...state, owners }, players);
    return {
      state: {
        ...state,
        players,
        owners,
        currentTurnIndex: adv.idx,
        round: adv.round,
        phase: adv.winnerId ? 'finished' : 'roll',
        winnerId: adv.winnerId,
        lastBanner: `${active.nickname} bought ${tile.name} for ₹${tile.price}!`,
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'SKIP_BUY') {
    if (state.phase !== 'decide') return { state, error: 'Roll first.' };
    const adv = advanceBizTurn(state, state.players);
    return {
      state: {
        ...state,
        currentTurnIndex: adv.idx,
        round: adv.round,
        phase: adv.winnerId ? 'finished' : 'roll',
        winnerId: adv.winnerId,
        lastBanner: `${active.nickname} skipped buying.`,
        seq: state.seq + 1,
      },
    };
  }

  // ROLL
  if (state.phase !== 'roll') return { state, error: 'Decide on this property first.' };
  const d1 = Math.floor(rng() * 6) + 1;
  const d2 = Math.floor(rng() * 6) + 1;
  const roll = d1 + d2;
  const players = state.players.map((p) => ({ ...p }));
  const me = players[pIdx];
  const oldPos = me.pos;
  me.pos = (me.pos + roll) % BIZ_BOARD.length;
  let note = `${me.nickname} rolled ${roll} → ${BIZ_BOARD[me.pos].name}`;
  if (me.pos < oldPos) {
    me.cash += 200;
    note += ' (+₹200 passed START)';
  }

  const tile = BIZ_BOARD[me.pos];
  const ownerId = state.owners[me.pos];

  if ((tile.kind === 'city' || tile.kind === 'utility') && !ownerId && me.cash >= tile.price) {
    return {
      state: { ...state, players, lastDice: roll, phase: 'decide', lastBanner: note, seq: state.seq + 1 },
    };
  }

  if ((tile.kind === 'city' || tile.kind === 'utility') && ownerId && ownerId !== me.id) {
    me.cash -= tile.rent;
    const owner = players.find((p) => p.id === ownerId);
    if (owner) owner.cash += tile.rent;
    note += ` (Paid ₹${tile.rent} rent to ${owner?.nickname ?? 'owner'})`;
  } else if (tile.kind === 'tax') {
    me.cash -= tile.rent;
    note += ` (Paid ₹${tile.rent} tax)`;
  } else if (tile.kind === 'chance') {
    const bonus = rng() < 0.5 ? 150 : -100;
    me.cash += bonus;
    note += bonus > 0 ? ' (Chance: +₹150!)' : ' (Chance: −₹100)';
  } else if (tile.kind === 'chest') {
    me.cash += 120;
    note += ' (Chest: +₹120!)';
  }

  if (me.cash < 0 && state.config.mode === 'classic') {
    me.bankrupt = true;
    note += ' — BANKRUPT!';
  }

  const adv = advanceBizTurn(state, players);
  return {
    state: {
      ...state,
      players,
      lastDice: roll,
      currentTurnIndex: adv.idx,
      round: adv.round,
      phase: adv.winnerId ? 'finished' : 'roll',
      winnerId: adv.winnerId,
      lastBanner: note,
      seq: state.seq + 1,
    },
  };
}
