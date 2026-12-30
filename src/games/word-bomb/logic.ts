import { ATLAS_PLACES, ATLAS_PLACE_SET } from '../../data/words/atlasPlaces';
import { COMMON_WORDS_SET, EASY_CHUNKS, NPAT_BOMB_CATEGORIES } from '../../data/words/wordPacks';
import type { RoomPlayer } from '../../types/protocol';

export type WordBombMode = 'substring' | 'npat-category' | 'atlas-bomb';

export interface WordBombConfig {
  mode: WordBombMode;
  fuseSec: 8 | 10 | 12;
  lenientGroupMode: boolean;
}

export const DEFAULT_WB_CONFIG: WordBombConfig = {
  mode: 'substring',
  fuseSec: 10,
  lenientGroupMode: true,
};

export interface WordBombState {
  config: WordBombConfig;
  prompt: string; // chunk / "Animal starting with M" / last letter
  requiredLetter: string;
  usedWords: string[];
  players: Array<{ id: string; nickname: string; color: string; emoji: string; lives: number; eliminated: boolean }>;
  currentTurnIndex: number;
  lastWord: string | null;
  lastPlayerId: string | null;
  lastBanner: string | null;
  fuseDeadline: number | null;
  winnerId: string | null;
  seq: number;
}

export type WordBombAction =
  | { type: 'SUBMIT'; word: string }
  | { type: 'DISPUTE' }
  | { type: 'BOOM' };

function makePrompt(mode: WordBombMode, lastWord: string | null, rng: () => number): { prompt: string; req: string } {
  if (mode === 'substring') {
    const chunk = EASY_CHUNKS[Math.floor(rng() * EASY_CHUNKS.length)];
    return { prompt: `Contains "${chunk.toUpperCase()}"`, req: chunk };
  }
  if (mode === 'npat-category') {
    const cat = NPAT_BOMB_CATEGORIES[Math.floor(rng() * NPAT_BOMB_CATEGORIES.length)];
    const letters = 'ABCDEFGHJKLMNOPRSTW';
    const L = letters[Math.floor(rng() * letters.length)];
    return { prompt: `${cat} starting with "${L}"`, req: L.toLowerCase() };
  }
  const L = lastWord ? lastWord[lastWord.length - 1].toUpperCase() : 'I';
  return { prompt: `Place starting with "${L}"`, req: L.toLowerCase() };
}

function nextAlive(players: WordBombState['players'], fromIdx: number): number {
  for (let s = 1; s <= players.length; s++) {
    const idx = (fromIdx + s) % players.length;
    if (!players[idx].eliminated) return idx;
  }
  return fromIdx;
}

export function createInitialWordBombState(
  roomPlayers: RoomPlayer[],
  config: WordBombConfig = DEFAULT_WB_CONFIG,
  rng: () => number = Math.random
): WordBombState {
  const safe = { ...DEFAULT_WB_CONFIG, ...config };
  const p = makePrompt(safe.mode, null, rng);
  return {
    config: safe,
    prompt: p.prompt,
    requiredLetter: p.req,
    usedWords: [],
    players: roomPlayers.map((pl) => ({ id: pl.playerId, nickname: pl.nickname, color: pl.color, emoji: pl.emoji, lives: 3, eliminated: false })),
    currentTurnIndex: 0,
    lastWord: null,
    lastPlayerId: null,
    lastBanner: `Bomb armed (${safe.fuseSec}s)! Pass it fast!`,
    fuseDeadline: Date.now() + safe.fuseSec * 1000,
    winnerId: null,
    seq: 0,
  };
}

export function reduceWordBomb(
  state: WordBombState,
  action: WordBombAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: WordBombState; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };
  const pIdx = state.currentTurnIndex;
  const active = state.players[pIdx];

  if (action.type === 'DISPUTE') {
    if (!state.lastPlayerId || !state.lastWord) return { state, error: 'Nothing to dispute.' };
    if (senderPlayerId === state.lastPlayerId) return { state, error: 'Cannot dispute yourself.' };
    const idx = state.players.findIndex((p) => p.id === state.lastPlayerId);
    const players = state.players.map((p, i) => {
      if (i !== idx) return p;
      const lives = p.lives - 1;
      return { ...p, lives, eliminated: lives <= 0 };
    });
    const alive = players.filter((p) => !p.eliminated);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    return {
      state: {
        ...state,
        players,
        lastWord: null,
        lastPlayerId: null,
        lastBanner: `Disputed "${state.lastWord}" — ${state.players[idx]?.nickname} loses a life!`,
        fuseDeadline: winnerId ? null : Date.now() + state.config.fuseSec * 1000,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  if (!active || active.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  if (action.type === 'BOOM') {
    const players = state.players.map((p, i) => {
      if (i !== pIdx) return p;
      const lives = p.lives - 1;
      return { ...p, lives, eliminated: lives <= 0 };
    });
    const alive = players.filter((p) => !p.eliminated);
    const winnerId = alive.length === 1 ? alive[0].id : null;
    const nextP = makePrompt(state.config.mode, state.lastWord, rng);
    return {
      state: {
        ...state,
        players,
        prompt: nextP.prompt,
        requiredLetter: nextP.req,
        currentTurnIndex: winnerId ? pIdx : nextAlive(players, pIdx),
        lastBanner: `💥 BOOM! ${active.nickname} lost a life!`,
        fuseDeadline: winnerId ? null : Date.now() + state.config.fuseSec * 1000,
        winnerId,
        seq: state.seq + 1,
      },
    };
  }

  // SUBMIT
  const norm = action.word.trim().toLowerCase();
  if (!norm || norm.length < 2) return { state, error: 'Type a real word!' };
  if (state.usedWords.includes(norm)) return { state, error: 'Word already used!' };

  if (state.config.mode === 'substring') {
    if (!norm.includes(state.requiredLetter)) {
      return { state, error: `Word must contain "${state.requiredLetter.toUpperCase()}".` };
    }
    if (!state.config.lenientGroupMode && !COMMON_WORDS_SET.has(norm)) {
      return { state, error: 'Word not in common list (enable Lenient Mode or try another).' };
    }
  } else if (state.config.mode === 'npat-category') {
    if (!norm.startsWith(state.requiredLetter)) {
      return { state, error: `Answer must start with "${state.requiredLetter.toUpperCase()}".` };
    }
  } else {
    if (!norm.startsWith(state.requiredLetter)) {
      return { state, error: `Place must start with "${state.requiredLetter.toUpperCase()}".` };
    }
    if (!state.config.lenientGroupMode && !ATLAS_PLACE_SET.has(norm)) {
      return { state, error: 'Not found in offline Atlas list (enable Lenient Mode to allow all places).' };
    }
  }

  const nextP = makePrompt(state.config.mode, norm, rng);
  return {
    state: {
      ...state,
      prompt: nextP.prompt,
      requiredLetter: nextP.req,
      usedWords: [...state.usedWords, norm],
      lastWord: norm,
      lastPlayerId: senderPlayerId,
      currentTurnIndex: nextAlive(state.players, pIdx),
      lastBanner: `${active.nickname}: "${norm}" ✓`,
      fuseDeadline: Date.now() + state.config.fuseSec * 1000,
      seq: state.seq + 1,
    },
  };
}

export function getWordBombBotMove(state: WordBombState, botId: string): WordBombAction | null {
  if (state.winnerId) return null;
  const active = state.players[state.currentTurnIndex];
  if (!active || active.id !== botId) return null;

  const used = new Set(state.usedWords);
  const req = state.requiredLetter.toLowerCase();

  let pool: string[] = [];
  if (state.config.mode === 'substring') {
    pool = Array.from(COMMON_WORDS_SET).filter((w) => w.includes(req) && !used.has(w));
  } else if (state.config.mode === 'atlas-bomb') {
    pool = ATLAS_PLACES.filter((p) => p.startsWith(req) && !used.has(p));
  } else {
    // npat-category: pick from common words + atlas places starting with req
    pool = [
      ...Array.from(COMMON_WORDS_SET),
      ...ATLAS_PLACES,
    ].filter((w) => w.startsWith(req) && !used.has(w));
  }

  if (pool.length === 0) return { type: 'BOOM' };
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return { type: 'SUBMIT', word: pick };
}

