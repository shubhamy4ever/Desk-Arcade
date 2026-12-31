import { shuffleCards } from '../../engines/cards/deck';
import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export type CoupRole = 'duke' | 'assassin' | 'captain' | 'ambassador' | 'contessa';

export const COUP_META: Record<CoupRole, { label: string; emoji: string; power: string; color: string }> = {
  duke: { label: 'Duke', emoji: '👑', power: 'Tax (+3) · Blocks Foreign Aid', color: '#E879F9' },
  assassin: { label: 'Assassin', emoji: '🗡️', power: 'Assassinate (3 coins)', color: '#FB7185' },
  captain: { label: 'Captain', emoji: '⚓', power: 'Steal (2 coins) · Blocks Steal', color: '#38BDF8' },
  ambassador: { label: 'Ambassador', emoji: '📜', power: 'Exchange · Blocks Steal', color: '#34D399' },
  contessa: { label: 'Contessa', emoji: '🛡️', power: 'Blocks Assassinate', color: '#FBBF24' },
};

export type CoupActionKind =
  | 'income'
  | 'foreign-aid'
  | 'coup'
  | 'tax'
  | 'assassinate'
  | 'steal'
  | 'exchange';

export interface CoupCard {
  id: string;
  role: CoupRole;
  revealed: boolean;
}

export interface CoupPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  coins: number;
  cards: CoupCard[];
}

export interface CoupPending {
  actorId: string;
  kind: CoupActionKind;
  targetId?: string;
  claimedRole?: CoupRole;
  blockerId?: string;
  blockerRole?: CoupRole;
  label: string;
  passedIds: string[];
  stage: 'action-response' | 'block-response';
}

export type CoupPhase = 'turn' | 'response' | 'lose-card' | 'finished';

export interface CoupState {
  phase: CoupPhase;
  players: CoupPlayerInternal[];
  deck: CoupRole[];
  currentTurnIndex: number;
  pending: CoupPending | null;
  pendingAfterLoseCard: CoupPending | null;
  loseCardPlayerId: string | null;
  loseCardReason: string | null;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export interface CoupPublicPlayer {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  coins: number;
  aliveCount: number;
  revealedRoles: CoupRole[];
}

export interface CoupPublicView {
  phase: CoupPhase;
  players: CoupPublicPlayer[];
  myCards: CoupCard[];
  currentTurnPlayerId: string | null;
  pending: CoupPending | null;
  loseCardPlayerId: string | null;
  loseCardReason: string | null;
  lastBanner: string;
  winnerId: string | null;
}

export type CoupAction =
  | { type: 'ACT'; kind: CoupActionKind; targetPlayerId?: string }
  | { type: 'ALLOW' }
  | { type: 'CHALLENGE' }
  | { type: 'BLOCK'; role: CoupRole }
  | { type: 'LOSE_CARD'; cardId: string };

const BLOCK_ROLES: Partial<Record<CoupActionKind, CoupRole[]>> = {
  'foreign-aid': ['duke'],
  assassinate: ['contessa'],
  steal: ['captain', 'ambassador'],
};

const ACTION_CLAIM: Partial<Record<CoupActionKind, CoupRole>> = {
  tax: 'duke',
  assassinate: 'assassin',
  steal: 'captain',
  exchange: 'ambassador',
};

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `cp_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

function isAlive(p: CoupPlayerInternal): boolean {
  return p.cards.some((c) => !c.revealed);
}

function nextAliveIdx(players: CoupPlayerInternal[], from: number): number {
  for (let s = 1; s <= players.length; s++) {
    const i = (from + s) % players.length;
    if (isAlive(players[i])) return i;
  }
  return from;
}

function maybeWin(state: CoupState): CoupState {
  const alive = state.players.filter(isAlive);
  if (alive.length <= 1) {
    const w = alive[0];
    return {
      ...state,
      phase: 'finished',
      pending: null,
      loseCardPlayerId: null,
      winnerId: w?.id ?? null,
      lastBanner: w ? `🏆 ${w.nickname} rules the court!` : 'Match over!',
    };
  }
  return state;
}

function advanceTurn(state: CoupState): CoupState {
  const checked = maybeWin(state);
  if (checked.phase === 'finished') return checked;
  const nextIdx = nextAliveIdx(checked.players, checked.currentTurnIndex);
  return {
    ...checked,
    phase: 'turn',
    pending: null,
    loseCardPlayerId: null,
    loseCardReason: null,
    currentTurnIndex: nextIdx,
    pendingAfterLoseCard: null,
    lastBanner: `${checked.players[nextIdx].nickname}'s turn!`,
  };
}

function finishAfterLoseCard(
  state: CoupState,
  pendingAction: CoupPending | null,
  rng: () => number
): CoupState {
  const checked = maybeWin({ ...state, pendingAfterLoseCard: null });
  if (checked.phase === 'finished') return checked;
  if (pendingAction) {
    return resolveActionEffect(
      { ...checked, pending: null, loseCardPlayerId: null, loseCardReason: null },
      pendingAction,
      rng
    );
  }
  return advanceTurn(checked);
}

function promptLoseCard(
  state: CoupState,
  targetId: string,
  reason: string,
  followUpAction: CoupPending | null = null,
  rng: () => number = Math.random
): CoupState {
  const target = state.players.find((p) => p.id === targetId);
  if (!target) return finishAfterLoseCard(state, followUpAction, rng);
  const unrevealed = target.cards.filter((c) => !c.revealed);
  if (unrevealed.length === 0) return finishAfterLoseCard(state, followUpAction, rng);
  if (unrevealed.length === 1) {
    // Auto-reveal last card!
    const players = state.players.map((p) =>
      p.id === targetId ? { ...p, cards: p.cards.map((c) => ({ ...c, revealed: true })) } : p
    );
    const updated: CoupState = {
      ...state,
      players,
      lastBanner: `💀 ${target.nickname} lost their ${COUP_META[unrevealed[0].role].label} and is OUT!`,
    };
    return finishAfterLoseCard(updated, followUpAction, rng);
  }
  return {
    ...state,
    phase: 'lose-card',
    pending: null,
    pendingAfterLoseCard: followUpAction,
    loseCardPlayerId: targetId,
    loseCardReason: reason,
    lastBanner: `${target.nickname}: ${reason}`,
  };
}

function resolveActionEffect(state: CoupState, pending: CoupPending, rng: () => number): CoupState {
  const actor = state.players.find((p) => p.id === pending.actorId);
  const target = pending.targetId ? state.players.find((p) => p.id === pending.targetId) : undefined;
  if (!actor) return advanceTurn(state);

  switch (pending.kind) {
    case 'income':
      return advanceTurn({
        ...state,
        players: state.players.map((p) => (p.id === actor.id ? { ...p, coins: p.coins + 1 } : p)),
        lastBanner: `${actor.nickname} took Income (+1 coin).`,
      });
    case 'foreign-aid':
      return advanceTurn({
        ...state,
        players: state.players.map((p) => (p.id === actor.id ? { ...p, coins: p.coins + 2 } : p)),
        lastBanner: `${actor.nickname} took Foreign Aid (+2 coins).`,
      });
    case 'tax':
      return advanceTurn({
        ...state,
        players: state.players.map((p) => (p.id === actor.id ? { ...p, coins: p.coins + 3 } : p)),
        lastBanner: `👑 ${actor.nickname} collected Tax (+3 coins).`,
      });
    case 'steal': {
      if (!target) return advanceTurn(state);
      const amt = Math.min(2, target.coins);
      return advanceTurn({
        ...state,
        players: state.players.map((p) => {
          if (p.id === target.id) return { ...p, coins: p.coins - amt };
          if (p.id === actor.id) return { ...p, coins: p.coins + amt };
          return p;
        }),
        lastBanner: `⚓ ${actor.nickname} stole ${amt} coin(s) from ${target.nickname}!`,
      });
    }
    case 'exchange': {
      const aliveCards = actor.cards.filter((c) => !c.revealed);
      const deck = shuffleCards([...state.deck, ...aliveCards.map((c) => c.role)], rng);
      const newRoles = deck.splice(0, aliveCards.length);
      let rIdx = 0;
      const players = state.players.map((p) => {
        if (p.id !== actor.id) return p;
        return {
          ...p,
          cards: p.cards.map((c) => (c.revealed ? c : { ...c, role: newRoles[rIdx++] })),
        };
      });
      return advanceTurn({
        ...state,
        players,
        deck,
        lastBanner: `📜 ${actor.nickname} exchanged influence with the Court deck.`,
      });
    }
    case 'assassinate': {
      if (!target || !isAlive(target)) return advanceTurn(state);
      return promptLoseCard(state, target.id, 'Assassinated! Pick an influence card to lose.');
    }
    case 'coup': {
      if (!target || !isAlive(target)) return advanceTurn(state);
      return promptLoseCard(state, target.id, 'Couped! Pick an influence card to lose.');
    }
  }
}

export function createInitialCoupState(roomPlayers: RoomPlayer[], rng: () => number = Math.random): CoupState {
  const roles: CoupRole[] = ['duke', 'assassin', 'captain', 'ambassador', 'contessa'];
  const fullDeck = shuffleCards(
    roles.flatMap((r) => [r, r, r]),
    rng
  );
  let seq = 0;
  const players: CoupPlayerInternal[] = roomPlayers.slice(0, 6).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    coins: 2,
    cards: [
      { id: `cp_${++seq}`, role: fullDeck.pop()!, revealed: false },
      { id: `cp_${++seq}`, role: fullDeck.pop()!, revealed: false },
    ],
  }));

  return {
    phase: 'turn',
    players,
    deck: fullDeck,
    currentTurnIndex: 0,
    pending: null,
    pendingAfterLoseCard: null,
    loseCardPlayerId: null,
    loseCardReason: null,
    lastBanner: `${players[0]?.nickname ?? 'Player'}'s turn — take an action or bluff!`,
    winnerId: null,
    seq: 1,
  };
}

export function reduceCoup(
  state: CoupState,
  action: CoupAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: CoupState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Game over!' };
  const seq = state.seq + 1;

  if (action.type === 'LOSE_CARD') {
    if (state.phase !== 'lose-card' || state.loseCardPlayerId !== senderPlayerId) {
      return { state, error: 'Not waiting for you to lose a card.' };
    }
    const me = state.players.find((p) => p.id === senderPlayerId)!;
    const card = me.cards.find((c) => c.id === action.cardId && !c.revealed);
    if (!card) return { state, error: 'Pick an unrevealed card.' };
    const players = state.players.map((p) =>
      p.id === senderPlayerId
        ? { ...p, cards: p.cards.map((c) => (c.id === action.cardId ? { ...c, revealed: true } : c)) }
        : p
    );
    const updated: CoupState = {
      ...state,
      players,
      seq,
      lastBanner: `💀 ${me.nickname} lost ${COUP_META[card.role].label}!`,
    };
    return {
      state: finishAfterLoseCard(updated, state.pendingAfterLoseCard ?? null, rng),
      events: [makeEvent(seq, 'LOST_CARD', { actorName: me.nickname, actorColor: me.color, role: COUP_META[card.role].label })],
    };
  }

  if (state.phase === 'response' && state.pending) {
    const p = state.pending;
    const sender = state.players.find((x) => x.id === senderPlayerId);
    if (!sender || !isAlive(sender)) return { state, error: 'Eliminated players cannot respond.' };
    const actor = state.players.find((x) => x.id === p.actorId);

    if (action.type === 'ALLOW') {
      const passed = Array.from(new Set([...p.passedIds, senderPlayerId]));
      const responderIds = state.players
        .filter((x) => isAlive(x) && x.id !== (p.stage === 'action-response' ? p.actorId : p.blockerId))
        .map((x) => x.id);
      if (responderIds.every((id) => passed.includes(id))) {
        if (p.stage === 'block-response') {
          return {
            state: advanceTurn({ ...state, seq, lastBanner: `🛡️ Block held! ${p.label} was blocked.` }),
            events: [makeEvent(seq, 'BLOCKED', { label: p.label })],
          };
        }
        return { state: resolveActionEffect({ ...state, seq }, p, rng) };
      }
      return { state: { ...state, pending: { ...p, passedIds: passed }, seq } };
    }

    if (action.type === 'BLOCK') {
      if (p.stage !== 'action-response') return { state, error: 'Already blocked.' };
      const allowedBlocks = BLOCK_ROLES[p.kind] ?? [];
      if (!allowedBlocks.includes(action.role)) {
        return { state, error: 'That role cannot block this action.' };
      }
      if ((p.kind === 'steal' || p.kind === 'assassinate') && p.targetId !== senderPlayerId) {
        return { state, error: 'Only the targeted player can block this.' };
      }
      const nextPending: CoupPending = {
        ...p,
        stage: 'block-response',
        blockerId: senderPlayerId,
        blockerRole: action.role,
        passedIds: [],
      };
      return {
        state: {
          ...state,
          pending: nextPending,
          lastBanner: `🛡️ ${sender.nickname} claims ${COUP_META[action.role].label} to BLOCK ${p.label}!`,
          seq,
        },
        events: [makeEvent(seq, 'BLOCK_CLAIM', { actorName: sender.nickname, actorColor: sender.color, role: COUP_META[action.role].label })],
      };
    }

    if (action.type === 'CHALLENGE') {
      const claimantId = p.stage === 'action-response' ? p.actorId : p.blockerId;
      const claimedRole = p.stage === 'action-response' ? p.claimedRole : p.blockerRole;
      if (!claimantId || !claimedRole) return { state, error: 'This action cannot be challenged.' };
      if (claimantId === senderPlayerId) return { state, error: 'Cannot challenge yourself.' };
      const claimant = state.players.find((x) => x.id === claimantId)!;
      const hasRole = claimant.cards.some((c) => !c.revealed && c.role === claimedRole);

      if (hasRole) {
        // Challenger loses! Claimant swaps the proven card back into deck.
        const idx = claimant.cards.findIndex((c) => !c.revealed && c.role === claimedRole);
        const deck = shuffleCards([...state.deck, claimedRole], rng);
        const newRole = deck.pop()!;
        const players = state.players.map((pl) => {
          if (pl.id !== claimant.id) return pl;
          const cards = [...pl.cards];
          cards[idx] = { ...cards[idx], role: newRole };
          return { ...pl, cards };
        });
        const afterProve: CoupState = {
          ...state,
          players,
          deck,
          seq,
          lastBanner: `✅ ${claimant.nickname} proved ${COUP_META[claimedRole].label}! ${sender.nickname} loses 1 card!`,
        };
        return {
          state: promptLoseCard(afterProve, sender.id, 'Failed challenge! Lose 1 influence card.'),
          events: [makeEvent(seq, 'CHALLENGE_FAIL', { actorName: sender.nickname, targetName: claimant.nickname })],
        };
      }

      // Bluff caught! Claimant loses 1 card (and if it was block-response, original action resolves AFTER card loss!)
      const msg = `🚨 CAUGHT! ${claimant.nickname} did NOT have ${COUP_META[claimedRole].label}!`;
      if (p.stage === 'block-response') {
        const afterCatch = promptLoseCard(
          { ...state, seq, lastBanner: msg },
          claimant.id,
          'Bluffing block caught! Lose 1 card.',
          p,
          rng
        );
        return {
          state: afterCatch,
          events: [makeEvent(seq, 'CHALLENGE_WIN', { actorName: sender.nickname, targetName: claimant.nickname })],
        };
      }
      return {
        state: promptLoseCard(
          { ...state, seq, lastBanner: `${actor?.nickname ?? ''} caught bluffing!` },
          claimant.id,
          'Bluff caught! Lose 1 card.',
          null,
          rng
        ),
        events: [makeEvent(seq, 'CHALLENGE_WIN', { actorName: sender.nickname, targetName: claimant.nickname })],
      };
    }

    return { state, error: 'Invalid response.' };
  }

  // --- TURN PHASE ---
  if (state.phase !== 'turn') return { state, error: 'Finish the current prompt first.' };
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) return { state, error: 'Wait for your turn.' };
  if (action.type !== 'ACT') return { state, error: 'Pick an action.' };

  if (current.coins >= 10 && action.kind !== 'coup') {
    return { state, error: 'With 10+ coins, you MUST Coup!' };
  }

  let nextPlayers = state.players;
  const target = action.targetPlayerId
    ? state.players.find((p) => p.id === action.targetPlayerId && p.id !== current.id && isAlive(p))
    : undefined;

  if ((action.kind === 'coup' || action.kind === 'assassinate' || action.kind === 'steal') && !target) {
    return { state, error: 'Pick a target player.' };
  }

  if (action.kind === 'coup') {
    if (current.coins < 7) return { state, error: 'Need 7 coins to Coup.' };
    nextPlayers = state.players.map((p) => (p.id === current.id ? { ...p, coins: p.coins - 7 } : p));
    return {
      state: resolveActionEffect(
        { ...state, players: nextPlayers, seq },
        { actorId: current.id, kind: 'coup', targetId: target!.id, label: `Coup → ${target!.nickname}`, passedIds: [], stage: 'action-response' },
        rng
      ),
      events: [makeEvent(seq, 'COUP', { actorName: current.nickname, actorColor: current.color, targetName: target!.nickname })],
    };
  }

  if (action.kind === 'income') {
    return {
      state: resolveActionEffect(
        { ...state, seq },
        { actorId: current.id, kind: 'income', label: 'Income', passedIds: [], stage: 'action-response' },
        rng
      ),
    };
  }

  if (action.kind === 'assassinate') {
    if (current.coins < 3) return { state, error: 'Need 3 coins to Assassinate.' };
    nextPlayers = state.players.map((p) => (p.id === current.id ? { ...p, coins: p.coins - 3 } : p));
  }

  const claimedRole = ACTION_CLAIM[action.kind];
  const label = target ? `${action.kind.toUpperCase()} → ${target.nickname}` : action.kind.toUpperCase();
  const pending: CoupPending = {
    actorId: current.id,
    kind: action.kind,
    targetId: target?.id,
    claimedRole,
    label,
    passedIds: [],
    stage: 'action-response',
  };

  return {
    state: {
      ...state,
      players: nextPlayers,
      phase: 'response',
      pending,
      lastBanner: claimedRole
        ? `${current.nickname} claims ${COUP_META[claimedRole].label} for ${label}!`
        : `${current.nickname} attempts ${label}!`,
      seq,
    },
    events: [makeEvent(seq, 'ACT', { actorName: current.nickname, actorColor: current.color, label })],
  };
}

export function projectCoupForPlayer(state: CoupState, playerId: string): CoupPublicView {
  const me = state.players.find((p) => p.id === playerId);
  return {
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      coins: p.coins,
      aliveCount: p.cards.filter((c) => !c.revealed).length,
      revealedRoles: p.cards.filter((c) => c.revealed).map((c) => c.role),
    })),
    myCards: me ? me.cards : [],
    currentTurnPlayerId: state.phase === 'turn' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    pending: state.pending,
    loseCardPlayerId: state.loseCardPlayerId,
    loseCardReason: state.loseCardReason,
    lastBanner: state.lastBanner,
    winnerId: state.winnerId,
  };
}

export function getCoupCurrentTurnPlayerId(state: CoupState): string | null {
  if (state.phase === 'finished') return null;
  if (state.phase === 'lose-card') return state.loseCardPlayerId;
  if (state.phase === 'response' && state.pending) {
    const waiting = state.players.find(
      (p) =>
        isAlive(p) &&
        p.id !== (state.pending!.stage === 'action-response' ? state.pending!.actorId : state.pending!.blockerId) &&
        !state.pending!.passedIds.includes(p.id)
    );
    return waiting?.id ?? null;
  }
  return state.players[state.currentTurnIndex]?.id ?? null;
}

export function getCoupBotMove(state: CoupState, botId: string): CoupAction | null {
  if (state.phase === 'finished') return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !isAlive(bot)) return null;

  if (state.phase === 'lose-card' && state.loseCardPlayerId === botId) {
    const alive = bot.cards.find((c) => !c.revealed);
    return alive ? { type: 'LOSE_CARD', cardId: alive.id } : null;
  }

  if (state.phase === 'response' && state.pending) {
    const p = state.pending;
    if (p.passedIds.includes(botId)) return null;
    if (p.stage === 'action-response' && p.actorId === botId) return null;
    if (p.stage === 'block-response' && p.blockerId === botId) return null;

    if (p.stage === 'action-response') {
      const myRoles = bot.cards.filter((c) => !c.revealed).map((c) => c.role);
      const blocks = BLOCK_ROLES[p.kind] ?? [];
      if (p.targetId === botId || p.kind === 'foreign-aid') {
        const match = blocks.find((r) => myRoles.includes(r));
        if (match && Math.random() < 0.8) return { type: 'BLOCK', role: match };
      }
      if (p.claimedRole && Math.random() < 0.18) return { type: 'CHALLENGE' };
    }
    return { type: 'ALLOW' };
  }

  if (state.phase !== 'turn' || state.players[state.currentTurnIndex]?.id !== botId) return null;
  const targets = state.players.filter((p) => p.id !== botId && isAlive(p));
  if (targets.length === 0) return null;
  const target = targets[Math.floor(Math.random() * targets.length)];
  const myRoles = bot.cards.filter((c) => !c.revealed).map((c) => c.role);

  if (bot.coins >= 7) return { type: 'ACT', kind: 'coup', targetPlayerId: target.id };
  if (bot.coins >= 3 && myRoles.includes('assassin') && Math.random() < 0.65) {
    return { type: 'ACT', kind: 'assassinate', targetPlayerId: target.id };
  }
  if (myRoles.includes('duke') || Math.random() < 0.2) return { type: 'ACT', kind: 'tax' };
  if (myRoles.includes('captain') && target.coins > 0) {
    return { type: 'ACT', kind: 'steal', targetPlayerId: target.id };
  }
  return { type: 'ACT', kind: Math.random() < 0.5 ? 'foreign-aid' : 'income' };
}

export function formatCoupLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    const actorColor = p.actorColor as string | undefined;
    switch (e.type) {
      case 'LOST_CARD':
        return { id: e.id, text: `💀 ${actor} lost ${p.role}`, tone: 'danger', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'CHALLENGE_WIN':
        return { id: e.id, text: `🚨 ${actor} caught ${p.targetName} bluffing!`, tone: 'success', actorName: actor, actorColor, timestamp: e.timestamp };
      case 'CHALLENGE_FAIL':
        return { id: e.id, text: `✅ ${p.targetName} proved their card vs ${actor}`, tone: 'warning', actorName: actor, actorColor, timestamp: e.timestamp };
      default:
        return { id: e.id, text: `${actor ?? 'Player'}: ${p.label ?? e.type}`, tone: 'info', actorName: actor, actorColor, timestamp: e.timestamp };
    }
  });
}

