import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export const CHANT_WORDS = ['taco', 'cat', 'goat', 'cheese', 'pizza'] as const;
export type ChantWord = (typeof CHANT_WORDS)[number];
export type TcgCardKind = ChantWord | 'gorilla' | 'groundhog' | 'narwhal';

export const TCG_META: Record<TcgCardKind, { label: string; emoji: string; action: string; color: string }> = {
  taco: { label: 'Taco', emoji: '🌮', action: 'SLAP!', color: '#FBBF24' },
  cat: { label: 'Cat', emoji: '🐱', action: 'SLAP!', color: '#38BDF8' },
  goat: { label: 'Goat', emoji: '🐐', action: 'SLAP!', color: '#A78BFA' },
  cheese: { label: 'Cheese', emoji: '🧀', action: 'SLAP!', color: '#FCD34D' },
  pizza: { label: 'Pizza', emoji: '🍕', action: 'SLAP!', color: '#FB7185' },
  gorilla: { label: 'Gorilla', emoji: '🦍', action: 'BEAT CHEST!', color: '#94A3B8' },
  groundhog: { label: 'Groundhog', emoji: '🦔', action: 'KNOCK TABLE!', color: '#D6D3D1' },
  narwhal: { label: 'Narwhal', emoji: '🐋', action: 'HORN CLAP!', color: '#22D3EE' },
};

export interface TcgPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  deck: TcgCardKind[];
}

export interface TcgState {
  phase: 'play' | 'slap-window' | 'finished';
  players: TcgPlayer[];
  currentTurnIndex: number;
  chantIndex: number; // next word to be spoken
  centerPile: TcgCardKind[];
  topCard: TcgCardKind | null;
  spokenWord: ChantWord | null;
  slapOrder: string[]; // playerIds in order they slapped
  slapOpenedAt: number | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface TcgPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardCount: number;
}

export interface TcgPublicView {
  phase: TcgState['phase'];
  players: TcgPublicPlayer[];
  currentTurnPlayerId: string | null;
  nextChantWord: ChantWord;
  centerPileCount: number;
  topCard: TcgCardKind | null;
  spokenWord: ChantWord | null;
  slapOrder: string[];
  mySlapped: boolean;
  lastBanner: string;
  winnerId: string | null;
}

export type TcgAction = { type: 'FLIP' } | { type: 'SLAP' };

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `tcg_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function buildDeck(rng: () => number): TcgCardKind[] {
  const deck: TcgCardKind[] = [];
  for (const w of CHANT_WORDS) {
    for (let i = 0; i < 11; i++) deck.push(w);
  }
  for (let i = 0; i < 3; i++) {
    deck.push('gorilla', 'groundhog', 'narwhal');
  }
  return shuffleCards(deck, rng);
}

function isSpecial(card: TcgCardKind): boolean {
  return card === 'gorilla' || card === 'groundhog' || card === 'narwhal';
}

export function createInitialTcgState(
  roomPlayers: RoomPlayer[],
  rng: () => number = Math.random
): TcgState {
  const group = roomPlayers.slice(0, 8);
  const full = buildDeck(rng);
  const perPlayer = Math.max(6, Math.floor(Math.min(full.length, group.length * 10) / group.length));
  const players: TcgPlayer[] = group.map((rp, i) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    deck: full.slice(i * perPlayer, (i + 1) * perPlayer),
  }));

  return {
    phase: 'play',
    players,
    currentTurnIndex: 0,
    chantIndex: 0,
    centerPile: [],
    topCard: null,
    spokenWord: null,
    slapOrder: [],
    slapOpenedAt: null,
    lastBanner: `Chant: TACO → CAT → GOAT → CHEESE → PIZZA! ${players[0]?.nickname ?? 'Player'}, flip!`,
    winnerId: null,
    seq: 1,
  };
}

function checkWinner(state: TcgState): TcgState {
  if (state.phase === 'slap-window') return state;
  const emptyPlayer = state.players.find((p) => p.deck.length === 0);
  if (emptyPlayer) {
    return {
      ...state,
      phase: 'finished',
      winnerId: emptyPlayer.id,
      lastBanner: `🏆 ${emptyPlayer.nickname} emptied their deck and wins!`,
    };
  }
  return state;
}

export function reduceTcg(
  state: TcgState,
  action: TcgAction,
  senderPlayerId: string
): { state: TcgState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Game over!' };

  if (action.type === 'FLIP') {
    if (state.phase !== 'play') return { state, error: 'SLAP FIRST!' };
    const current = state.players[state.currentTurnIndex];
    if (!current || current.id !== senderPlayerId) {
      return { state, error: 'Wait for your turn to flip.' };
    }
    if (current.deck.length === 0) {
      return { state: checkWinner(state) };
    }

    const [card, ...rest] = current.deck;
    const spoken = CHANT_WORDS[state.chantIndex];
    const nextPlayers = state.players.map((p, i) =>
      i === state.currentTurnIndex ? { ...p, deck: rest } : p
    );
    const nextPile = [card, ...state.centerPile];
    const seq = state.seq + 1;
    const match = card === spoken || isSpecial(card);

    if (match) {
      const meta = TCG_META[card];
      return {
        state: {
          ...state,
          players: nextPlayers,
          phase: 'slap-window',
          chantIndex: (state.chantIndex + 1) % CHANT_WORDS.length,
          centerPile: nextPile,
          topCard: card,
          spokenWord: spoken,
          slapOrder: [],
          slapOpenedAt: Date.now(),
          lastBanner: isSpecial(card)
            ? `${meta.emoji} ${meta.label.toUpperCase()}! ${meta.action}`
            : `🔥 MATCH! "${spoken.toUpperCase()}" — SLAP NOW!`,
          seq,
        },
        events: [makeEvent(seq, 'MATCH', { actorName: current.nickname, card, spoken })],
      };
    }

    // No match — advance turn
    const nextIdx = (state.currentTurnIndex + 1) % nextPlayers.length;
    const nextState: TcgState = {
      ...state,
      players: nextPlayers,
      currentTurnIndex: nextIdx,
      chantIndex: (state.chantIndex + 1) % CHANT_WORDS.length,
      centerPile: nextPile,
      topCard: card,
      spokenWord: spoken,
      lastBanner: `${current.nickname} said "${spoken.toUpperCase()}" → flipped ${TCG_META[card].emoji} ${TCG_META[card].label}`,
      seq,
    };
    return {
      state: checkWinner(nextState),
      events: [makeEvent(seq, 'FLIP', { actorName: current.nickname, card, spoken })],
    };
  }

  if (action.type === 'SLAP') {
    const slapper = state.players.find((p) => p.id === senderPlayerId);
    if (!slapper) return { state, error: 'Unknown player.' };
    const seq = state.seq + 1;

    // False slap penalty!
    if (state.phase === 'play') {
      if (state.centerPile.length === 0) return { state };
      const nextPlayers = state.players.map((p) =>
        p.id === slapper.id ? { ...p, deck: [...p.deck, ...state.centerPile] } : p
      );
      const slapperIdx = nextPlayers.findIndex((p) => p.id === slapper.id);
      return {
        state: {
          ...state,
          players: nextPlayers,
          centerPile: [],
          topCard: null,
          spokenWord: null,
          chantIndex: 0,
          currentTurnIndex: slapperIdx,
          lastBanner: `😬 Flinch! ${slapper.nickname} slapped early & takes ${state.centerPile.length} cards!`,
          seq,
        },
        events: [makeEvent(seq, 'FALSE_SLAP', { actorName: slapper.nickname, actorColor: slapper.color, count: state.centerPile.length })],
      };
    }

    // Valid slap window
    if (state.slapOrder.includes(senderPlayerId)) return { state };
    const nextOrder = [...state.slapOrder, senderPlayerId];
    const remaining = state.players.filter((p) => !nextOrder.includes(p.id));

    if (remaining.length === 1) {
      // Last player takes the pile!
      const loser = remaining[0];
      const loserIdx = state.players.findIndex((p) => p.id === loser.id);
      const pileSize = state.centerPile.length;
      const nextPlayers = state.players.map((p) =>
        p.id === loser.id ? { ...p, deck: [...p.deck, ...state.centerPile] } : p
      );
      const resolved: TcgState = {
        ...state,
        players: nextPlayers,
        phase: 'play',
        centerPile: [],
        topCard: null,
        spokenWord: null,
        slapOrder: [],
        slapOpenedAt: null,
        chantIndex: 0,
        currentTurnIndex: loserIdx,
        lastBanner: `👋 ${loser.nickname} was slowest & picks up ${pileSize} cards!`,
        seq,
      };
      return {
        state: checkWinner(resolved),
        events: [makeEvent(seq, 'SLAP_LOST', { actorName: loser.nickname, actorColor: loser.color, count: pileSize })],
      };
    }

    return {
      state: {
        ...state,
        slapOrder: nextOrder,
        lastBanner: `👋 ${slapper.nickname} slapped! (${nextOrder.length}/${state.players.length - 1})`,
        seq,
      },
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectTcgForPlayer(state: TcgState, playerId: string): TcgPublicView {
  return {
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      cardCount: p.deck.length,
    })),
    currentTurnPlayerId: state.phase === 'play' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    nextChantWord: CHANT_WORDS[state.chantIndex],
    centerPileCount: state.centerPile.length,
    topCard: state.topCard,
    spokenWord: state.spokenWord,
    slapOrder: state.slapOrder,
    mySlapped: state.slapOrder.includes(playerId),
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getTcgBotMove(state: TcgState, botId: string): TcgAction | null {
  if (state.phase === 'finished') return null;
  if (state.phase === 'slap-window') {
    if (state.slapOrder.includes(botId)) return null;
    // Wait a moment so humans can beat bots!
    const elapsed = state.slapOpenedAt ? Date.now() - state.slapOpenedAt : 2000;
    if (elapsed > 1400 || Math.random() < 0.4) {
      return { type: 'SLAP' };
    }
    return null;
  }
  if (state.phase === 'play' && state.players[state.currentTurnIndex]?.id === botId) {
    return { type: 'FLIP' };
  }
  return null;
}

export function formatTcgLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    const actorColor = p.actorColor as string | undefined;
    switch (e.type) {
      case 'SLAP_LOST':
        return { id: e.id, text: `👋 ${actor} slapped last (+${p.count} cards)`, tone: 'warning', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'FALSE_SLAP':
        return { id: e.id, text: `😬 ${actor} flinched early (+${p.count} cards)`, tone: 'danger', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'MATCH':
        return { id: e.id, text: `🔥 ${String(p.card).toUpperCase()} MATCH!`, tone: 'success', timestamp: e.timestamp };
      default:
        return { id: e.id, text: `${actor} flipped ${p.card}`, tone: 'neutral', actorName: actor, actorColor, timestamp: e.timestamp };
    }
  });
}

