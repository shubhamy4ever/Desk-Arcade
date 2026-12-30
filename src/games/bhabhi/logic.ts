import {
  RANK_POWER,
  createDeck,
  dealEvenly,
  formatCardShort,
  shuffleCards,
  sortHand,
  type Card,
  type Suit,
} from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export interface BhabhiPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Card[];
  finished: boolean;
}

export interface BhabhiTrickEntry {
  playerId: string;
  card: Card;
}

export interface BhabhiState {
  players: BhabhiPlayerInternal[];
  deckCount: number;
  trick: BhabhiTrickEntry[];
  ledSuit: Suit | null;
  waste: Card[];
  trickNumber: number;
  currentTurnIndex: number;
  lastBanner: string | null;
  lastThullaAt: number;
  loserId: string | null;
  winnerId: string | null;
  seq: number;
}

export interface BhabhiPublicView {
  players: Array<{
    id: string;
    nickname: string;
    color: string;
    emoji: string;
    cardCount: number;
    finished: boolean;
  }>;
  myHand: Card[];
  trick: BhabhiTrickEntry[];
  ledSuit: Suit | null;
  wasteCount: number;
  trickNumber: number;
  currentTurnPlayerId: string | null;
  lastBanner: string | null;
  lastThullaAt: number;
  loserId: string | null;
  winnerId: string | null;
  mustPlayId: string | null;
}

export type BhabhiAction = { type: 'PLAY_CARD'; cardId: string };

export function createInitialBhabhiState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): BhabhiState {
  const deckCount = roomPlayers.length >= 7 ? 2 : 1;
  const deck = shuffleCards(createDeck(deckCount), rng);
  const hands = dealEvenly(deck, roomPlayers.length).map((h) => sortHand(h, true));

  const players: BhabhiPlayerInternal[] = roomPlayers.map((p, i) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: hands[i],
    finished: false,
  }));

  // Player holding A♠ starts trick 1
  let starter = 0;
  for (let i = 0; i < players.length; i++) {
    if (players[i].hand.some((c) => c.rank === 'A' && c.suit === 'S')) {
      starter = i;
      break;
    }
  }

  return {
    players,
    deckCount,
    trick: [],
    ledSuit: null,
    waste: [],
    trickNumber: 1,
    currentTurnIndex: starter,
    lastBanner: 'Trick 1: Play A♠ to lead!',
    lastThullaAt: 0,
    loserId: null,
    winnerId: null,
    seq: 0,
  };
}

function nextActiveIndex(players: BhabhiPlayerInternal[], fromIdx: number): number {
  for (let step = 1; step <= players.length; step++) {
    const idx = (fromIdx + step) % players.length;
    if (!players[idx].finished && players[idx].hand.length > 0) return idx;
  }
  return fromIdx;
}

function highestLedPlayerId(trick: BhabhiTrickEntry[], ledSuit: Suit): string {
  let best = trick[0];
  for (const e of trick) {
    if (e.card.suit === ledSuit && (best.card.suit !== ledSuit || RANK_POWER[e.card.rank] > RANK_POWER[best.card.rank])) {
      best = e;
    }
  }
  return best.playerId;
}

export function reduceBhabhi(
  state: BhabhiState,
  action: BhabhiAction,
  senderPlayerId: string,
  now = Date.now()
): { state: BhabhiState; events?: GameEvent[]; error?: string } {
  if (state.loserId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];
  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const card = active.hand.find((c) => c.id === action.cardId);
  if (!card) return { state, error: 'Card not in your hand.' };

  // Trick 1 must be led with A♠
  if (state.trickNumber === 1 && state.trick.length === 0) {
    const aceSpades = active.hand.find((c) => c.rank === 'A' && c.suit === 'S');
    if (aceSpades && card.id !== aceSpades.id) {
      return { state, error: 'Must lead Trick 1 with A♠!' };
    }
  }

  // Must follow led suit if holding it
  if (state.ledSuit && card.suit !== state.ledSuit) {
    if (active.hand.some((c) => c.suit === state.ledSuit)) {
      return { state, error: `You must follow suit (${state.ledSuit}).` };
    }
  }

  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) } : { ...p, hand: [...p.hand] }
  );
  const trick = [...state.trick, { playerId: senderPlayerId, card }];
  const ledSuit = state.ledSuit ?? card.suit;
  const isOffSuit = state.ledSuit !== null && card.suit !== state.ledSuit;
  let waste = [...state.waste];
  let trickNumber = state.trickNumber;
  let nextTurn = pIdx;
  let lastBanner: string | null = null;
  let lastThullaAt = state.lastThullaAt;
  const events: GameEvent[] = [];
  const seq = state.seq + 1;

  // Check if trick ends due to THULLA (off-suit) OR all active players played
  const activeAtStart = state.players.filter((p) => !p.finished && p.hand.length > 0).length;
  const trickComplete = isOffSuit || trick.length >= activeAtStart;

  if (trickComplete) {
    const targetId = highestLedPlayerId(trick, ledSuit);
    const targetIdx = players.findIndex((p) => p.id === targetId);
    const allTrickCards = trick.map((t) => t.card);

    if (isOffSuit && state.trickNumber > 1) {
      // THULLA! Dump trick to highest card of led suit
      players[targetIdx].hand = sortHand([...players[targetIdx].hand, ...allTrickCards], true);
      lastBanner = `THULLA! ${players[targetIdx].nickname} picked up ${allTrickCards.length} cards!`;
      lastThullaAt = now;
      events.push({
        id: `bhabhi_thulla_${seq}_${now}`,
        type: 'BHABHI_THULLA',
        payload: { playerId: senderPlayerId, victimId: targetId, count: allTrickCards.length, card: formatCardShort(card) },
        timestamp: now,
      });
    } else {
      // Trick 1 is ALWAYS discarded to waste even if void; normal clean tricks also go to waste
      waste = [...waste, ...allTrickCards];
      lastBanner = `Trick #${trickNumber} cleared (${players[targetIdx].nickname} leads)`;
      events.push({
        id: `bhabhi_clear_${seq}_${now}`,
        type: 'BHABHI_CLEAR',
        payload: { leaderId: targetId, trickNumber },
        timestamp: now,
      });
    }

    // Check players who emptied their hand
    const remaining = players.filter((p) => p.hand.length > 0);
    // Final 2-player showdown draw from waste if 1 player emptied while 1 remains? Classic:
    // mark finished unless 2 players left and waste has cards? Wait: if someone empties hand cleanly, they are safe!
    for (const p of players) {
      if (p.hand.length === 0 && !p.finished) {
        p.finished = true;
      }
    }

    if (remaining.length <= 1) {
      const loser = remaining[0] || players[targetIdx];
      const winner = players.find((p) => p.id !== loser.id) || players[0];
      return {
        state: {
          ...state,
          players,
          trick: [],
          ledSuit: null,
          waste,
          trickNumber: trickNumber + 1,
          currentTurnIndex: targetIdx,
          lastBanner: `${loser.nickname} is the BHABHI!`,
          lastThullaAt,
          loserId: loser.id,
          winnerId: winner.id,
          seq,
        },
        events,
      };
    }

    trickNumber += 1;
    // If target player finished (emptied hand on clean trick), give lead to next active
    nextTurn = players[targetIdx].finished ? nextActiveIndex(players, targetIdx) : targetIdx;
    return {
      state: {
        ...state,
        players,
        trick: [],
        ledSuit: null,
        waste,
        trickNumber,
        currentTurnIndex: nextTurn,
        lastBanner,
        lastThullaAt,
        seq,
      },
      events,
    };
  }

  // Trick continues to next active player
  nextTurn = nextActiveIndex(players, pIdx);
  return {
    state: {
      ...state,
      players,
      trick,
      ledSuit,
      waste,
      currentTurnIndex: nextTurn,
      lastBanner: `${active.nickname} played ${formatCardShort(card)}`,
      seq,
    },
    events: [
      {
        id: `bhabhi_play_${seq}_${now}`,
        type: 'BHABHI_PLAY',
        payload: { playerId: senderPlayerId, card: formatCardShort(card) },
        timestamp: now,
      },
    ],
  };
}

export function projectBhabhi(state: BhabhiState, playerId: string): BhabhiPublicView {
  const me = state.players.find((p) => p.id === playerId);
  const mustPlay =
    state.trickNumber === 1 && state.trick.length === 0 && me
      ? me.hand.find((c) => c.rank === 'A' && c.suit === 'S')?.id ?? null
      : null;

  return {
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.hand.length,
      finished: p.finished,
    })),
    myHand: me ? me.hand : [],
    trick: state.trick,
    ledSuit: state.ledSuit,
    wasteCount: state.waste.length,
    trickNumber: state.trickNumber,
    currentTurnPlayerId: state.loserId ? null : state.players[state.currentTurnIndex]?.id ?? null,
    lastBanner: state.lastBanner,
    lastThullaAt: state.lastThullaAt,
    loserId: state.loserId,
    winnerId: state.winnerId,
    mustPlayId: mustPlay,
  };
}

export function formatBhabhiLog(events: GameEvent[], state: BhabhiState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const out: GameLogEntry[] = [];
  for (const e of events) {
    const p = e.payload as { playerId?: string; victimId?: string; count?: number; card?: string; leaderId?: string; trickNumber?: number };
    const actor = p?.playerId ? byId.get(p.playerId) : undefined;
    if (e.type === 'BHABHI_THULLA') {
      const victim = p?.victimId ? byId.get(p.victimId) : undefined;
      out.push({
        id: `log_${e.id}`,
        text: `💥 THULLA! ${actor?.nickname ?? 'Player'} hit ${victim?.nickname ?? 'Rival'} (+${p?.count ?? 0} cards)`,
        tone: 'danger',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: e.timestamp,
      });
    } else if (e.type === 'BHABHI_CLEAR') {
      const leader = p?.leaderId ? byId.get(p.leaderId) : undefined;
      out.push({
        id: `log_${e.id}`,
        text: `Trick #${p?.trickNumber} cleared — ${leader?.nickname ?? 'Player'} leads`,
        tone: 'neutral',
        timestamp: e.timestamp,
      });
    }
  }
  return out;
}
