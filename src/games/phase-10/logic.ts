import type { BotDifficulty, GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type Phase10Color = 'red' | 'blue' | 'green' | 'yellow';
export type Phase10Card =
  | { id: string; kind: 'number'; color: Phase10Color; value: number }
  | { id: string; kind: 'wild' }
  | { id: string; kind: 'skip' };

export type PhaseGroupKind = 'set' | 'run' | 'color';

export interface PhaseRequirement {
  label: string;
  groups: Array<{ kind: PhaseGroupKind; size: number }>;
}

export const ALL_PHASES: PhaseRequirement[] = [
  { label: '2 sets of 3', groups: [{ kind: 'set', size: 3 }, { kind: 'set', size: 3 }] },
  { label: '1 set of 3 + 1 run of 4', groups: [{ kind: 'set', size: 3 }, { kind: 'run', size: 4 }] },
  { label: '1 set of 4 + 1 run of 4', groups: [{ kind: 'set', size: 4 }, { kind: 'run', size: 4 }] },
  { label: '1 run of 7', groups: [{ kind: 'run', size: 7 }] },
  { label: '1 run of 8', groups: [{ kind: 'run', size: 8 }] },
  { label: '1 run of 9', groups: [{ kind: 'run', size: 9 }] },
  { label: '2 sets of 4', groups: [{ kind: 'set', size: 4 }, { kind: 'set', size: 4 }] },
  { label: '7 cards of 1 color', groups: [{ kind: 'color', size: 7 }] },
  { label: '1 set of 5 + 1 set of 2', groups: [{ kind: 'set', size: 5 }, { kind: 'set', size: 2 }] },
  { label: '1 set of 5 + 1 set of 3', groups: [{ kind: 'set', size: 5 }, { kind: 'set', size: 3 }] },
];

export const QUICK_PHASE_INDICES = [0, 1, 3, 6, 7]; // 5 fast varied phases

export interface Phase10Config {
  mode: 'quick-5' | 'classic-10';
}

export const DEFAULT_PHASE10_CONFIG: Phase10Config = { mode: 'quick-5' };

export interface TabledGroup {
  id: string;
  kind: PhaseGroupKind;
  cards: Phase10Card[];
}

export interface Phase10PlayerState {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  hand: Phase10Card[];
  phaseIndex: number; // index into activePhases list
  score: number;
  skipped: boolean;
  laidPhase: boolean;
  tabledGroups: TabledGroup[];
}

export interface Phase10State {
  config: Phase10Config;
  deck: Phase10Card[];
  discard: Phase10Card[];
  players: Phase10PlayerState[];
  currentTurnIndex: number;
  turnPhase: 'draw' | 'play';
  round: number;
  roundOver: boolean;
  lastRoundSummary: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface Phase10PublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  cardCount: number;
  phaseNumber: number;
  phaseLabel: string;
  score: number;
  skipped: boolean;
  laidPhase: boolean;
  tabledGroups: TabledGroup[];
}

export interface Phase10PublicView {
  config: Phase10Config;
  totalPhases: number;
  deckCount: number;
  topDiscard: Phase10Card | null;
  players: Phase10PublicPlayer[];
  myHand: Phase10Card[];
  currentTurnPlayerId: string | null;
  turnPhase: 'draw' | 'play';
  round: number;
  roundOver: boolean;
  lastRoundSummary: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type Phase10Action =
  | { type: 'DRAW_DECK' }
  | { type: 'DRAW_DISCARD' }
  | { type: 'LAY_PHASE'; groups: string[][] }
  | { type: 'HIT'; cardId: string; targetPlayerId: string; groupId: string; end?: 'low' | 'high' }
  | { type: 'DISCARD'; cardId: string; skipTargetId?: string }
  | { type: 'NEXT_ROUND' };

const COLORS: Phase10Color[] = ['red', 'blue', 'green', 'yellow'];

export function getPhaseList(config: Phase10Config): PhaseRequirement[] {
  return config.mode === 'classic-10'
    ? ALL_PHASES
    : QUICK_PHASE_INDICES.map((i) => ALL_PHASES[i]);
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildPhase10Deck(roundTag = 1): Phase10Card[] {
  const cards: Phase10Card[] = [];
  let seq = 0;
  for (const color of COLORS) {
    for (let v = 1; v <= 12; v++) {
      for (let copy = 0; copy < 2; copy++) {
        cards.push({ id: `p10_${roundTag}_${seq++}`, kind: 'number', color, value: v });
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    cards.push({ id: `p10_${roundTag}_${seq++}`, kind: 'wild' });
  }
  for (let i = 0; i < 4; i++) {
    cards.push({ id: `p10_${roundTag}_${seq++}`, kind: 'skip' });
  }
  return shuffle(cards);
}

export function cardPoints(card: Phase10Card): number {
  if (card.kind === 'wild') return 25;
  if (card.kind === 'skip') return 15;
  return card.value >= 10 ? 10 : 5;
}

export function isValidSet(cards: Phase10Card[], minSize = 2): boolean {
  if (cards.length < minSize) return false;
  if (cards.some((c) => c.kind === 'skip')) return false;
  const nums = cards.filter((c): c is Extract<Phase10Card, { kind: 'number' }> => c.kind === 'number');
  if (nums.length === 0) return true; // all wilds
  const val = nums[0].value;
  return nums.every((c) => c.value === val);
}

export function isValidColorFlush(cards: Phase10Card[], minSize = 2): boolean {
  if (cards.length < minSize) return false;
  if (cards.some((c) => c.kind === 'skip')) return false;
  const nums = cards.filter((c): c is Extract<Phase10Card, { kind: 'number' }> => c.kind === 'number');
  if (nums.length === 0) return true;
  const col = nums[0].color;
  return nums.every((c) => c.color === col);
}

/**
 * Validates whether cards can form a consecutive run between 1..12 using wilds
 * to fill any internal or edge gaps (never exceeding the 1..12 range).
 */
export function isValidRun(cards: Phase10Card[], minSize = 2): boolean {
  const len = cards.length;
  if (len < minSize || len > 12) return false;
  if (cards.some((c) => c.kind === 'skip')) return false;
  const nums = cards.filter((c): c is Extract<Phase10Card, { kind: 'number' }> => c.kind === 'number');
  if (nums.length === 0) return true;
  const values = nums.map((c) => c.value);
  const unique = new Set(values);
  if (unique.size !== values.length) return false; // duplicate values cannot be in a run
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  return maxV - minV < len;
}

export function canGroupMatchKind(cards: Phase10Card[], kind: PhaseGroupKind, minSize: number): boolean {
  if (kind === 'set') return isValidSet(cards, minSize);
  if (kind === 'run') return isValidRun(cards, minSize);
  return isValidColorFlush(cards, minSize);
}

function dealRound(
  players: Phase10PlayerState[],
  round: number,
  startingIndex: number
): { deck: Phase10Card[]; discard: Phase10Card[]; players: Phase10PlayerState[]; currentTurnIndex: number } {
  const deck = buildPhase10Deck(round);
  const dealtPlayers = players.map((p) => ({
    ...p,
    hand: deck.splice(0, 10),
    skipped: false,
    laidPhase: false,
    tabledGroups: [],
  }));
  // Pick a clean number card to start the discard pile
  let firstIdx = deck.findIndex((c) => c.kind === 'number');
  if (firstIdx === -1) firstIdx = 0;
  const [starter] = deck.splice(firstIdx, 1);
  return {
    deck,
    discard: starter ? [starter] : [],
    players: dealtPlayers,
    currentTurnIndex: startingIndex % dealtPlayers.length,
  };
}

export function createInitialPhase10State(
  roomPlayers: RoomPlayer[],
  config: Phase10Config = DEFAULT_PHASE10_CONFIG
): Phase10State {
  const safe: Phase10Config = {
    mode: config?.mode === 'classic-10' ? 'classic-10' : 'quick-5',
  };
  const basePlayers: Phase10PlayerState[] = roomPlayers.slice(0, 6).map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    hand: [],
    phaseIndex: 0,
    score: 0,
    skipped: false,
    laidPhase: false,
    tabledGroups: [],
  }));
  const dealt = dealRound(basePlayers, 1, 0);
  const phases = getPhaseList(safe);
  return {
    config: safe,
    ...dealt,
    turnPhase: 'draw',
    round: 1,
    roundOver: false,
    lastRoundSummary: null,
    lastBanner: `Round 1 — Goal: ${phases[0].label}. Draw a card to begin!`,
    winnerId: null,
    seq: 0,
  };
}

function drawOne(state: Phase10State): { card: Phase10Card | null; deck: Phase10Card[]; discard: Phase10Card[] } {
  let deck = state.deck;
  let discard = state.discard;
  if (deck.length === 0) {
    if (discard.length <= 1) return { card: null, deck, discard };
    const top = discard[discard.length - 1];
    deck = shuffle(discard.slice(0, -1));
    discard = [top];
  } else {
    deck = [...deck];
  }
  const card = deck.pop() ?? null;
  return { card, deck, discard };
}

function advanceTurn(players: Phase10PlayerState[], currentIndex: number): { nextPlayers: Phase10PlayerState[]; nextIndex: number; skippedName: string | null } {
  const nextPlayers = players.map((p) => ({ ...p }));
  let idx = (currentIndex + 1) % nextPlayers.length;
  let skippedName: string | null = null;
  // Skip at most one full cycle safely
  for (let guard = 0; guard < nextPlayers.length; guard++) {
    if (nextPlayers[idx].skipped) {
      skippedName = nextPlayers[idx].nickname;
      nextPlayers[idx].skipped = false;
      idx = (idx + 1) % nextPlayers.length;
    } else {
      break;
    }
  }
  return { nextPlayers, nextIndex: idx, skippedName };
}

function makeEvt(seq: number, type: string, payload: Record<string, unknown>): GameEvent {
  return { id: `p10_evt_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

export function reducePhase10(
  state: Phase10State,
  action: Phase10Action,
  senderPlayerId: string
): { state: Phase10State; events?: GameEvent[]; error?: string } {
  if (state.winnerId) return { state, error: 'Match finished.' };

  if (action.type === 'NEXT_ROUND') {
    if (!state.roundOver) return { state, error: 'Round is still active.' };
    const nextRound = state.round + 1;
    const dealt = dealRound(state.players, nextRound, nextRound - 1);
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        ...dealt,
        round: nextRound,
        turnPhase: 'draw',
        roundOver: false,
        lastRoundSummary: null,
        lastBanner: `Round ${nextRound} started — draw a card!`,
        seq,
      },
      events: [makeEvt(seq, 'ROUND_START', { message: `Round ${nextRound} started!` })],
    };
  }

  if (state.roundOver) return { state, error: 'Tap Next Round to continue!' };

  const cur = state.players[state.currentTurnIndex];
  if (!cur || cur.id !== senderPlayerId) return { state, error: 'Not your turn.' };

  const phases = getPhaseList(state.config);
  const seq = state.seq + 1;

  if (action.type === 'DRAW_DECK') {
    if (state.turnPhase !== 'draw') return { state, error: 'You already drew this turn.' };
    const drawn = drawOne(state);
    if (!drawn.card) return { state, error: 'Deck is empty.' };
    const players = state.players.map((p, i) =>
      i === state.currentTurnIndex ? { ...p, hand: [...p.hand, drawn.card!] } : p
    );
    return {
      state: {
        ...state,
        deck: drawn.deck,
        discard: drawn.discard,
        players,
        turnPhase: 'play',
        lastBanner: `${cur.nickname} drew from deck.`,
        seq,
      },
      events: [makeEvt(seq, 'DRAW', { message: `${cur.nickname} drew a card` })],
    };
  }

  if (action.type === 'DRAW_DISCARD') {
    if (state.turnPhase !== 'draw') return { state, error: 'You already drew this turn.' };
    if (state.discard.length === 0) return { state, error: 'Discard pile is empty.' };
    const top = state.discard[state.discard.length - 1];
    if (top.kind === 'skip') return { state, error: 'Cannot pick up a Skip card!' };
    const players = state.players.map((p, i) =>
      i === state.currentTurnIndex ? { ...p, hand: [...p.hand, top] } : p
    );
    return {
      state: {
        ...state,
        discard: state.discard.slice(0, -1),
        players,
        turnPhase: 'play',
        lastBanner: `${cur.nickname} took ${top.kind === 'wild' ? 'WILD' : `${top.color.toUpperCase()} ${top.value}`} from discard.`,
        seq,
      },
      events: [makeEvt(seq, 'DRAW_DISCARD', { message: `${cur.nickname} picked from discard` })],
    };
  }

  if (action.type === 'LAY_PHASE') {
    if (state.turnPhase !== 'play') return { state, error: 'Draw a card first!' };
    if (cur.laidPhase) return { state, error: 'You already completed your Phase this round!' };
    const req = phases[cur.phaseIndex];
    if (!req) return { state, error: 'All phases already completed.' };
    if (action.groups.length !== req.groups.length) {
      return { state, error: `Phase requires ${req.label}.` };
    }
    const usedIds = new Set<string>();
    const cardMap = new Map(cur.hand.map((c) => [c.id, c]));
    const tabledGroups: TabledGroup[] = [];
    for (let g = 0; g < req.groups.length; g++) {
      const ids = action.groups[g];
      const spec = req.groups[g];
      const grpCards: Phase10Card[] = [];
      for (const cid of ids) {
        if (usedIds.has(cid)) return { state, error: 'Duplicate card used in Phase.' };
        const card = cardMap.get(cid);
        if (!card) return { state, error: 'Card not found in hand.' };
        usedIds.add(cid);
        grpCards.push(card);
      }
      if (!canGroupMatchKind(grpCards, spec.kind, spec.size)) {
        return { state, error: `Group ${g + 1} does not satisfy ${spec.kind} of ${spec.size}!` };
      }
      tabledGroups.push({ id: `grp_${seq}_${g}`, kind: spec.kind, cards: grpCards });
    }
    const remaining = cur.hand.filter((c) => !usedIds.has(c.id));
    const players = state.players.map((p, i) =>
      i === state.currentTurnIndex
        ? { ...p, hand: remaining, laidPhase: true, tabledGroups }
        : p
    );
    return {
      state: {
        ...state,
        players,
        lastBanner: `🎉 ${cur.nickname} laid Phase ${cur.phaseIndex + 1} (${req.label})!`,
        seq,
      },
      events: [makeEvt(seq, 'PHASE_LAID', { message: `${cur.nickname} completed Phase ${cur.phaseIndex + 1}: ${req.label}!` })],
    };
  }

  if (action.type === 'HIT') {
    if (state.turnPhase !== 'play') return { state, error: 'Draw a card first!' };
    if (!cur.laidPhase) return { state, error: 'Lay down your own Phase before hitting!' };
    const card = cur.hand.find((c) => c.id === action.cardId);
    if (!card) return { state, error: 'Card not in hand.' };
    if (card.kind === 'skip') return { state, error: 'Skip cards cannot be hit onto phases.' };
    const targetIdx = state.players.findIndex((p) => p.id === action.targetPlayerId);
    if (targetIdx === -1) return { state, error: 'Target player not found.' };
    const target = state.players[targetIdx];
    const grpIdx = target.tabledGroups.findIndex((g) => g.id === action.groupId);
    if (grpIdx === -1) return { state, error: 'Target group not found.' };
    const grp = target.tabledGroups[grpIdx];
    const nextCards = action.end === 'low' ? [card, ...grp.cards] : [...grp.cards, card];
    if (!canGroupMatchKind(nextCards, grp.kind, grp.cards.length + 1)) {
      return { state, error: 'That card cannot hit onto that group.' };
    }
    const players = state.players.map((p, i) => {
      let next = p;
      if (i === state.currentTurnIndex) {
        next = { ...next, hand: next.hand.filter((c) => c.id !== card.id) };
      }
      if (i === targetIdx) {
        const updatedGroups = next.tabledGroups.map((g, gi) =>
          gi === grpIdx ? { ...g, cards: nextCards } : g
        );
        next = { ...next, tabledGroups: updatedGroups };
      }
      return next;
    });

    // Check if hitting emptied player's hand → Round Over!
    if (players[state.currentTurnIndex].hand.length === 0) {
      return finishRound({ ...state, players }, state.currentTurnIndex, seq, cur.nickname);
    }

    return {
      state: {
        ...state,
        players,
        lastBanner: `⚡ ${cur.nickname} hit onto ${target.nickname}'s ${grp.kind}!`,
        seq,
      },
      events: [makeEvt(seq, 'HIT', { message: `${cur.nickname} hit onto ${target.nickname}'s ${grp.kind}` })],
    };
  }

  if (action.type === 'DISCARD') {
    if (state.turnPhase !== 'play') return { state, error: 'Draw a card first!' };
    const card = cur.hand.find((c) => c.id === action.cardId);
    if (!card) return { state, error: 'Card not in hand.' };

    let players = state.players.map((p, i) =>
      i === state.currentTurnIndex
        ? { ...p, hand: p.hand.filter((c) => c.id !== card.id) }
        : { ...p }
    );
    const discard = [...state.discard, card];

    if (players[state.currentTurnIndex].hand.length === 0) {
      return finishRound({ ...state, players, discard }, state.currentTurnIndex, seq, cur.nickname);
    }

    let skippedTargetName: string | null = null;
    if (card.kind === 'skip') {
      const targetIdx = action.skipTargetId
        ? players.findIndex((p) => p.id === action.skipTargetId && p.id !== cur.id)
        : (state.currentTurnIndex + 1) % players.length;
      if (targetIdx !== -1 && players[targetIdx].id !== cur.id) {
        players[targetIdx].skipped = true;
        skippedTargetName = players[targetIdx].nickname;
      }
    }

    const advanced = advanceTurn(players, state.currentTurnIndex);
    const banner = skippedTargetName
      ? `⏭️ ${cur.nickname} skipped ${skippedTargetName}!`
      : advanced.skippedName
        ? `⏭️ ${advanced.skippedName} was skipped — ${advanced.nextPlayers[advanced.nextIndex].nickname}'s turn!`
        : `${advanced.nextPlayers[advanced.nextIndex].nickname}'s turn — draw a card.`;

    return {
      state: {
        ...state,
        players: advanced.nextPlayers,
        discard,
        currentTurnIndex: advanced.nextIndex,
        turnPhase: 'draw',
        lastBanner: banner,
        seq,
      },
      events: [
        makeEvt(seq, card.kind === 'skip' ? 'SKIP' : 'DISCARD', {
          message: skippedTargetName ? `${cur.nickname} skipped ${skippedTargetName}` : `${cur.nickname} discarded`,
        }),
      ],
    };
  }

  return { state, error: 'Unknown action.' };
}

function finishRound(
  state: Phase10State,
  finisherIdx: number,
  seq: number,
  finisherName: string
): { state: Phase10State; events: GameEvent[] } {
  const phases = getPhaseList(state.config);
  const scored = state.players.map((p, i) => {
    const added = p.hand.reduce((sum, c) => sum + cardPoints(c), 0);
    const nextPhaseIndex = p.laidPhase || i === finisherIdx ? p.phaseIndex + 1 : p.phaseIndex;
    return {
      ...p,
      score: p.score + added,
      phaseIndex: nextPhaseIndex,
    };
  });

  const finishedMatch = scored.filter((p) => p.phaseIndex >= phases.length);
  let winnerId: string | null = null;
  if (finishedMatch.length > 0) {
    winnerId = [...finishedMatch].sort((a, b) => a.score - b.score)[0].id;
  }

  const summary = scored
    .map((p) => `${p.nickname}: P${Math.min(phases.length, p.phaseIndex + 1)} (${p.score}pt)`)
    .join(' · ');

  return {
    state: {
      ...state,
      players: scored,
      roundOver: !winnerId,
      winnerId,
      lastRoundSummary: summary,
      lastBanner: winnerId
        ? `🏆 ${scored.find((p) => p.id === winnerId)?.nickname} wins Phase 10!`
        : `🎉 ${finisherName} cleared Round ${state.round}!`,
      seq,
    },
    events: [
      makeEvt(seq, winnerId ? 'WIN' : 'ROUND_END', {
        message: winnerId
          ? `${scored.find((p) => p.id === winnerId)?.nickname} won Phase 10!`
          : `${finisherName} won Round ${state.round}!`,
      }),
    ],
  };
}

export function projectPhase10(state: Phase10State, playerId: string): Phase10PublicView {
  const phases = getPhaseList(state.config);
  const me = state.players.find((p) => p.id === playerId);
  return {
    config: state.config,
    totalPhases: phases.length,
    deckCount: state.deck.length,
    topDiscard: state.discard.length > 0 ? state.discard[state.discard.length - 1] : null,
    players: state.players.map((p) => {
      const clampedIdx = Math.min(phases.length - 1, p.phaseIndex);
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        emoji: p.emoji,
        cardCount: p.hand.length,
        phaseNumber: Math.min(phases.length, p.phaseIndex + 1),
        phaseLabel: phases[clampedIdx]?.label ?? 'Done!',
        score: p.score,
        skipped: p.skipped,
        laidPhase: p.laidPhase,
        tabledGroups: p.tabledGroups,
      };
    }),
    myHand: me ? me.hand : [],
    currentTurnPlayerId: state.winnerId || state.roundOver ? null : state.players[state.currentTurnIndex]?.id ?? null,
    turnPhase: state.turnPhase,
    round: state.round,
    roundOver: state.roundOver,
    lastRoundSummary: state.lastRoundSummary,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
    seq: state.seq,
  };
}

/**
 * Helper solver: tries to build valid card ID groups matching a PhaseRequirement
 * from a player's hand (used by both the "Auto-Build Phase" UI button and Bots!).
 */
export function findValidPhaseGroups(hand: Phase10Card[], req: PhaseRequirement): string[][] | null {
  const usable = hand.filter((c) => c.kind !== 'skip');
  const buildCandidates = (pool: Phase10Card[], spec: { kind: PhaseGroupKind; size: number }): string[][] => {
    const wilds = pool.filter((c) => c.kind === 'wild');
    const nums = pool.filter((c): c is Extract<Phase10Card, { kind: 'number' }> => c.kind === 'number');
    const out: string[][] = [];

    if (spec.kind === 'set') {
      const byVal = new Map<number, Phase10Card[]>();
      for (const n of nums) {
        const list = byVal.get(n.value) ?? [];
        list.push(n);
        byVal.set(n.value, list);
      }
      const sorted = Array.from(byVal.values()).sort((a, b) => b.length - a.length);
      for (const list of sorted) {
        if (list.length + wilds.length >= spec.size) {
          const take = list.slice(0, spec.size);
          const need = spec.size - take.length;
          out.push([...take, ...wilds.slice(0, need)].map((c) => c.id));
        }
      }
    } else if (spec.kind === 'color') {
      const byCol = new Map<Phase10Color, Phase10Card[]>();
      for (const n of nums) {
        const list = byCol.get(n.color) ?? [];
        list.push(n);
        byCol.set(n.color, list);
      }
      const sorted = Array.from(byCol.values()).sort((a, b) => b.length - a.length);
      for (const list of sorted) {
        if (list.length + wilds.length >= spec.size) {
          const take = list.slice(0, spec.size);
          const need = spec.size - take.length;
          out.push([...take, ...wilds.slice(0, need)].map((c) => c.id));
        }
      }
    } else {
      // Run of spec.size within 1..12
      const byVal = new Map<number, Phase10Card>();
      for (const n of nums) {
        if (!byVal.has(n.value)) byVal.set(n.value, n);
      }
      for (let start = 1; start <= 13 - spec.size; start++) {
        const picked: Phase10Card[] = [];
        let wIdx = 0;
        let ok = true;
        for (let v = start; v < start + spec.size; v++) {
          const c = byVal.get(v);
          if (c) picked.push(c);
          else if (wIdx < wilds.length) picked.push(wilds[wIdx++]);
          else { ok = false; break; }
        }
        if (ok) out.push(picked.map((c) => c.id));
      }
    }
    return out;
  };

  const solve = (idx: number, pool: Phase10Card[], acc: string[][]): string[][] | null => {
    if (idx >= req.groups.length) return acc;
    const cands = buildCandidates(pool, req.groups[idx]).slice(0, 6);
    for (const ids of cands) {
      const used = new Set(ids);
      const res = solve(idx + 1, pool.filter((c) => !used.has(c.id)), [...acc, ids]);
      if (res) return res;
    }
    return null;
  };

  return solve(0, usable, []);
}

export function getPhase10BotAction(
  state: Phase10State,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): Phase10Action | null {
  if (state.winnerId) return null;
  if (state.roundOver) return { type: 'NEXT_ROUND' };
  const cur = state.players[state.currentTurnIndex];
  if (!cur || cur.id !== botId) return null;

  const phases = getPhaseList(state.config);
  const req = phases[cur.phaseIndex];

  if (state.turnPhase === 'draw') {
    const top = state.discard[state.discard.length - 1];
    if (top && top.kind !== 'skip' && difficulty !== 'chill') {
      if (top.kind === 'wild') return { type: 'DRAW_DISCARD' };
      const sameVal = cur.hand.filter((c) => c.kind === 'number' && c.value === top.value).length;
      if (sameVal >= 2 && req?.groups.some((g) => g.kind === 'set')) {
        return { type: 'DRAW_DISCARD' };
      }
    }
    return { type: 'DRAW_DECK' };
  }

  // Try laying current Phase immediately
  if (!cur.laidPhase && req) {
    const solved = findValidPhaseGroups(cur.hand, req);
    if (solved) return { type: 'LAY_PHASE', groups: solved };
  }

  // If laid Phase, try hitting eligible tabled groups
  if (cur.laidPhase) {
    for (const card of cur.hand) {
      if (card.kind === 'skip') continue;
      for (const target of state.players) {
        for (const grp of target.tabledGroups) {
          if (canGroupMatchKind([...grp.cards, card], grp.kind, grp.cards.length + 1)) {
            return { type: 'HIT', cardId: card.id, targetPlayerId: target.id, groupId: grp.id };
          }
        }
      }
    }
  }

  // Discard highest-point non-wild card (or Skip targeting next rival)
  const skip = cur.hand.find((c) => c.kind === 'skip');
  if (skip) {
    const rival = state.players.find((p) => p.id !== botId);
    return { type: 'DISCARD', cardId: skip.id, skipTargetId: rival?.id };
  }
  const sorted = [...cur.hand].sort((a, b) => cardPoints(b) - cardPoints(a));
  return sorted[0] ? { type: 'DISCARD', cardId: sorted[0].id } : null;
}

export function formatPhase10Log(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => ({
    id: e.id,
    text: String((e.payload as Record<string, unknown>)?.message || e.type),
    tone: e.type === 'WIN' || e.type === 'PHASE_LAID' ? 'success' : e.type === 'SKIP' ? 'warning' : 'neutral',
    timestamp: e.timestamp,
  }));
}

