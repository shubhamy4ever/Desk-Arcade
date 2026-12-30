import { CHARADES_PACKS } from '../../data/party-packs/partyPacks';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface CharadesConfig {
  packName: string;
  mode: 'acting' | 'emoji';
  emojiCap: 5 | 8 | 12;
}

export const DEFAULT_CHARADES_CONFIG: CharadesConfig = {
  packName: 'Bollywood Classics & 2000s',
  mode: 'emoji',
  emojiCap: 8,
};

export interface CharadesState {
  config: CharadesConfig;
  deck: string[];
  secretTitle: string;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: 0 | 1 }>;
  actorIndex: number;
  scores: [number, number];
  emojiClues: string[];
  guesses: Array<{ playerId: string; text: string; correct: boolean }>;
  winnerId: string | null;
  seq: number;
}

export type CharadesAction =
  | { type: 'SEND_EMOJI'; emojis: string }
  | { type: 'GUESS'; text: string }
  | { type: 'CORRECT' }
  | { type: 'SKIP' };

function isOnlyEmojis(str: string): boolean {
  // Reject ASCII letters and digits strictly
  return !/[a-zA-Z0-9]/.test(str);
}

function nextTitle(state: CharadesState): { deck: string[]; title: string } {
  const list = CHARADES_PACKS[state.config.packName] || CHARADES_PACKS['Bollywood Classics & 2000s'];
  const deck = state.deck.length > 0 ? [...state.deck] : shuffleCards(list);
  return { deck, title: deck.pop()! };
}

export function createInitialCharadesState(
  roomPlayers: RoomPlayer[],
  config: CharadesConfig = DEFAULT_CHARADES_CONFIG,
  rng: () => number = Math.random
): CharadesState {
  const safe = { ...DEFAULT_CHARADES_CONFIG, ...config };
  const list = CHARADES_PACKS[safe.packName] || CHARADES_PACKS['Bollywood Classics & 2000s'];
  const deck = shuffleCards(list, rng);
  return {
    config: safe,
    deck,
    secretTitle: deck.pop()!,
    players: roomPlayers.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: (i % 2) as 0 | 1,
    })),
    actorIndex: 0,
    scores: [0, 0],
    emojiClues: [],
    guesses: [],
    winnerId: null,
    seq: 0,
  };
}

export function reduceCharades(
  state: CharadesState,
  action: CharadesAction,
  senderPlayerId: string
): { state: CharadesState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const actor = state.players[state.actorIndex];

  if (action.type === 'SEND_EMOJI') {
    if (senderPlayerId !== actor.id) return { state, error: 'Only the actor sends emojis.' };
    const clean = action.emojis.trim();
    if (!clean) return { state };
    if (!isOnlyEmojis(clean)) {
      return { state, error: 'Emoji Charades strictly forbids letters & numbers!' };
    }
    const count = Array.from(clean).filter((ch) => ch.trim()).length;
    if (count > state.config.emojiCap) {
      return { state, error: `Emoji limit is ${state.config.emojiCap}.` };
    }
    return { state: { ...state, emojiClues: [...state.emojiClues, clean], seq: state.seq + 1 } };
  }

  if (action.type === 'CORRECT' || action.type === 'SKIP') {
    const scores: [number, number] = [...state.scores];
    if (action.type === 'CORRECT') scores[actor.team] += 1;
    const won = scores[actor.team] >= 7;
    const next = nextTitle(state);
    return {
      state: {
        ...state,
        scores,
        deck: next.deck,
        secretTitle: next.title,
        actorIndex: won ? state.actorIndex : (state.actorIndex + 1) % state.players.length,
        emojiClues: [],
        guesses: [],
        winnerId: won ? actor.id : null,
        seq: state.seq + 1,
      },
    };
  }

  // GUESS
  if (senderPlayerId === actor.id) return { state, error: 'Actor cannot guess.' };
  const clean = action.text.trim();
  if (!clean) return { state };
  const correct = clean.toLowerCase() === state.secretTitle.toLowerCase();
  if (correct) {
    const scores: [number, number] = [...state.scores];
    scores[actor.team] += 1;
    const won = scores[actor.team] >= 7;
    const next = nextTitle(state);
    return {
      state: {
        ...state,
        scores,
        deck: next.deck,
        secretTitle: next.title,
        actorIndex: won ? state.actorIndex : (state.actorIndex + 1) % state.players.length,
        emojiClues: [],
        guesses: [],
        winnerId: won ? senderPlayerId : null,
        seq: state.seq + 1,
      },
    };
  }
  return {
    state: {
      ...state,
      guesses: [...state.guesses.slice(-10), { playerId: senderPlayerId, text: clean, correct: false }],
      seq: state.seq + 1,
    },
  };
}

export function projectCharades(state: CharadesState, playerId: string) {
  const actor = state.players[state.actorIndex];
  const isActor = actor?.id === playerId;
  return {
    config: state.config,
    actorId: actor.id,
    isActor,
    secretTitle: isActor || state.winnerId ? state.secretTitle : null,
    players: state.players,
    scores: state.scores,
    emojiClues: state.emojiClues,
    guesses: state.guesses,
    winnerId: state.winnerId,
  };
}

