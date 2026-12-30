import { STARTER_TRUMP_PACKS, type TrumpCard, type TrumpPack } from '../../data/trump-packs/packs';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface TrumpConfig {
  packId: string;
  customPack?: TrumpPack | null;
}

export const DEFAULT_TRUMP_CONFIG: TrumpConfig = {
  packId: STARTER_TRUMP_PACKS[0].id,
  customPack: null,
};

export interface TrumpState {
  packName: string;
  statKeys: string[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; deck: TrumpCard[]; wins: number }>;
  currentTurnIndex: number;
  lastReveal: { statKey: string; winnerId: string; entries: Array<{ playerId: string; card: TrumpCard; value: number }> } | null;
  winnerId: string | null;
  seq: number;
}

export interface TrumpPublicView {
  packName: string;
  statKeys: string[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; cardCount: number; wins: number }>;
  myTopCard: TrumpCard | null;
  currentTurnPlayerId: string | null;
  lastReveal: TrumpState['lastReveal'];
  winnerId: string | null;
}

export type TrumpAction = { type: 'CALL_STAT'; statKey: string };

export function createInitialTrumpState(
  roomPlayers: RoomPlayer[],
  config: TrumpConfig = DEFAULT_TRUMP_CONFIG,
  rng: () => number = Math.random
): TrumpState {
  const pack =
    config.customPack ||
    STARTER_TRUMP_PACKS.find((p) => p.id === config.packId) ||
    STARTER_TRUMP_PACKS[0];
  const shuffled = shuffleCards(pack.cards, rng);
  const hands: TrumpCard[][] = roomPlayers.map(() => []);
  shuffled.forEach((c, i) => hands[i % roomPlayers.length].push(c));

  return {
    packName: pack.name,
    statKeys: pack.statKeys,
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      deck: hands[i],
      wins: 0,
    })),
    currentTurnIndex: 0,
    lastReveal: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceTrump(
  state: TrumpState,
  action: TrumpAction,
  senderPlayerId: string
): { state: TrumpState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };
  if (!state.statKeys.includes(action.statKey)) return { state, error: 'Invalid stat.' };

  const alive = state.players.filter((p) => p.deck.length > 0);
  const entries = alive.map((p) => {
    const card = p.deck[0];
    return { playerId: p.id, card, value: card.stats[action.statKey] ?? 0 };
  });
  entries.sort((a, b) => b.value - a.value);
  const roundWinnerId = entries[0].playerId;
  const swept = entries.map((e) => e.card);

  const players = state.players.map((p) => {
    if (p.deck.length === 0) return p;
    const rest = p.deck.slice(1);
    if (p.id === roundWinnerId) {
      return { ...p, deck: [...rest, ...swept], wins: p.wins + 1 };
    }
    return { ...p, deck: rest };
  });

  const survivors = players.filter((p) => p.deck.length > 0);
  const winnerId = survivors.length === 1 ? survivors[0].id : null;
  const nextTurn = players.findIndex((p) => p.id === roundWinnerId);

  return {
    state: {
      ...state,
      players,
      currentTurnIndex: nextTurn === -1 ? 0 : nextTurn,
      lastReveal: { statKey: action.statKey, winnerId: roundWinnerId, entries },
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectTrump(state: TrumpState, playerId: string): TrumpPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    packName: state.packName,
    statKeys: state.statKeys,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.deck.length,
      wins: p.wins,
    })),
    myTopCard: me && me.deck.length > 0 ? me.deck[0] : null,
    currentTurnPlayerId: state.winnerId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    lastReveal: state.lastReveal,
    winnerId: state.winnerId,
  };
}
