import type { BotDifficulty, RoomPlayer } from '../../types/protocol';

export type NinjaTrial = 'knife' | 'shuriken' | 'quickdraw' | 'bamboo';

export interface NinjaReflexState {
  trial: NinjaTrial;
  trialIndex: number; // 0..3 (4 distinct trials)
  phase: 'wait' | 'active' | 'round-end' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string; score: number; chops: number }>;
  // Round 1: Knife Throw spinning log
  logAngle: number;
  stuckKnives: Array<{ angle: number; ownerId: string }>;
  appleAngle: number;
  // Round 2: Shuriken target
  targetAngle: number;
  bombAngle: number;
  // Round 3: Quick-Draw
  strikeOrder: string[];
  falseStarted: string[];
  // Round 4: Bamboo needle (-1..1)
  needlePos: number;
  needleDir: 1 | -1;
  simTimeMs: number;
  trialTimeLimitMs: number;
  lastBanner: string;
  winnerId: string | null;
  seq: number;
}

export type NinjaAction =
  | { type: 'ACT' }
  | { type: 'SIGNAL_SLASH' }
  | { type: 'NEXT_TRIAL' }
  | { type: 'TICK_SIM'; dtMs?: number };

const TRIALS: NinjaTrial[] = ['knife', 'shuriken', 'quickdraw', 'bamboo'];
const TAU = Math.PI * 2;

function norm(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}
function adiff(a: number, b: number): number {
  const d = Math.abs(norm(a) - norm(b));
  return Math.min(d, TAU - d);
}

function bannerForTrial(t: NinjaTrial): string {
  switch (t) {
    case 'knife': return 'Round 1 — KNIFE THROW! Stick kunai in clean wood (+1) or hit apple (+2)!';
    case 'shuriken': return 'Round 2 — SHURIKEN! Hit targets (+2) & avoid red bombs (−2)!';
    case 'quickdraw': return 'Round 3 — QUICK-DRAW! Wait silently for SLASH! (no false starts!)';
    case 'bamboo': return 'Round 4 — BAMBOO CHOP! Hit the gold center (+3) or green zone (+1)!';
  }
}

export function createInitialNinjaState(roomPlayers: RoomPlayer[]): NinjaReflexState {
  return {
    trial: 'knife',
    trialIndex: 0,
    phase: 'active',
    players: roomPlayers.slice(0, 4).map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      score: 0,
      chops: 0,
    })),
    logAngle: 0,
    stuckKnives: [
      { angle: 0.4, ownerId: 'env' },
      { angle: 3.1, ownerId: 'env' },
    ],
    appleAngle: 1.7,
    targetAngle: 0,
    bombAngle: Math.PI,
    strikeOrder: [],
    falseStarted: [],
    needlePos: 0,
    needleDir: 1,
    simTimeMs: 0,
    trialTimeLimitMs: 12000,
    lastBanner: bannerForTrial('knife'),
    winnerId: null,
    seq: 0,
  };
}

function nextTrialState(state: NinjaReflexState): NinjaReflexState {
  const nextIdx = state.trialIndex + 1;
  if (nextIdx >= TRIALS.length) {
    const winnerId = [...state.players].sort((a, b) => b.score - a.score)[0]?.id ?? null;
    return {
      ...state,
      phase: 'finished',
      winnerId,
      lastBanner: `🥷 ${state.players.find((p) => p.id === winnerId)?.nickname ?? 'Player'} is the Ninja Master!`,
      seq: state.seq + 1,
    };
  }
  const trial = TRIALS[nextIdx];
  return {
    ...state,
    trial,
    trialIndex: nextIdx,
    phase: trial === 'quickdraw' ? 'wait' : 'active',
    simTimeMs: 0,
    strikeOrder: [],
    falseStarted: [],
    players: state.players.map((p) => ({ ...p, chops: 0 })),
    lastBanner: bannerForTrial(trial),
    seq: state.seq + 1,
  };
}

export function reduceNinja(
  state: NinjaReflexState,
  action: NinjaAction,
  senderPlayerId: string
): { state: NinjaReflexState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'NEXT_TRIAL') {
    return { state: nextTrialState(state) };
  }

  if (action.type === 'SIGNAL_SLASH') {
    if (state.trial !== 'quickdraw' || state.phase !== 'wait') return { state };
    return {
      state: {
        ...state,
        phase: 'active',
        lastBanner: '⚔️ SLASH! TAP NOW!',
        seq: state.seq + 1,
      },
    };
  }

  if (action.type === 'TICK_SIM') {
    const dt = Math.max(8, Math.min(80, action.dtMs ?? 33.33));
    const dtSec = dt / 1000;
    const simTimeMs = state.simTimeMs + dt;
    let needlePos = state.needlePos + state.needleDir * 2.1 * dtSec;
    let needleDir = state.needleDir;
    if (needlePos > 1) { needlePos = 1; needleDir = -1; }
    if (needlePos < -1) { needlePos = -1; needleDir = 1; }

    const updated: NinjaReflexState = {
      ...state,
      logAngle: norm(state.logAngle + 1.9 * dtSec),
      targetAngle: norm(state.targetAngle + 2.3 * dtSec),
      bombAngle: norm(state.bombAngle - 1.7 * dtSec),
      needlePos,
      needleDir,
      simTimeMs,
      seq: state.seq + 1,
    };

    if (state.trial !== 'quickdraw' && simTimeMs >= state.trialTimeLimitMs) {
      return { state: nextTrialState(updated) };
    }
    return { state: updated };
  }

  // Player ACT
  const idx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (idx === -1) return { state, error: 'Unknown player.' };
  const players = state.players.map((p) => ({ ...p }));
  const me = players[idx];
  const throwAngle = norm((idx / players.length) * TAU);

  if (state.trial === 'knife') {
    const localHit = norm(throwAngle - state.logAngle);
    const clash = state.stuckKnives.some((k) => adiff(k.angle, localHit) < 0.25);
    if (clash) {
      me.score = Math.max(0, me.score - 1);
      return {
        state: {
          ...state,
          players,
          lastBanner: `💥 ${me.nickname}'s knife clanged off an obstacle (−1)!`,
          seq: state.seq + 1,
        },
      };
    }
    const appleHit = adiff(state.appleAngle, localHit) < 0.35;
    me.score += appleHit ? 2 : 1;
    return {
      state: {
        ...state,
        players,
        stuckKnives: [...state.stuckKnives.slice(-10), { angle: localHit, ownerId: me.id }],
        appleAngle: appleHit ? norm(state.appleAngle + 2.2) : state.appleAngle,
        lastBanner: appleHit
          ? `🍎 ${me.nickname} sliced the golden apple (+2)!`
          : `🔪 ${me.nickname} stuck a knife (+1)!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.trial === 'shuriken') {
    const hitBomb = adiff(state.bombAngle, throwAngle) < 0.45;
    const hitBull = adiff(state.targetAngle, throwAngle) < 0.55;
    if (hitBomb) {
      me.score = Math.max(0, me.score - 2);
      return { state: { ...state, players, lastBanner: `💣 ${me.nickname} hit a red decoy bomb (−2)!`, seq: state.seq + 1 } };
    }
    me.score += hitBull ? 2 : 1;
    return {
      state: {
        ...state,
        players,
        lastBanner: hitBull ? `🎯 ${me.nickname} nailed bullseye (+2)!` : `✦ ${me.nickname} grazed target (+1)!`,
        seq: state.seq + 1,
      },
    };
  }

  if (state.trial === 'quickdraw') {
    if (state.phase === 'wait') {
      if (state.falseStarted.includes(me.id)) return { state };
      return {
        state: {
          ...state,
          falseStarted: [...state.falseStarted, me.id],
          lastBanner: `⚠️ ${me.nickname} false-started (0 pts)!`,
          seq: state.seq + 1,
        },
      };
    }
    if (state.strikeOrder.includes(me.id) || state.falseStarted.includes(me.id)) return { state };
    const strikeOrder = [...state.strikeOrder, me.id];
    const pts = Math.max(1, 5 - strikeOrder.length); // +4, +3, +2, +1
    me.score += pts;
    const doneCount = strikeOrder.length + state.falseStarted.length;
    if (doneCount >= players.length) {
      return { state: nextTrialState({ ...state, players, strikeOrder }) };
    }
    return {
      state: { ...state, players, strikeOrder, lastBanner: `⚔️ ${me.nickname} slashed (+${pts})!`, seq: state.seq + 1 },
    };
  }

  // Round 4: Bamboo Chop
  if (me.chops >= 5) return { state };
  me.chops += 1;
  const absN = Math.abs(state.needlePos);
  const pts = absN <= 0.16 ? 3 : absN <= 0.48 ? 1 : 0;
  me.score += pts;
  const allDone = players.every((p) => p.chops >= 5);
  if (allDone) {
    return { state: nextTrialState({ ...state, players }) };
  }
  return {
    state: {
      ...state,
      players,
      lastBanner: pts === 3 ? `✨ ${me.nickname} GOLD CHOP (+3)!` : pts === 1 ? `🎋 ${me.nickname} clean chop (+1)` : `${me.nickname} missed!`,
      seq: state.seq + 1,
    },
  };
}

export function getNinjaBotAction(
  state: NinjaReflexState,
  botId: string,
  difficulty: BotDifficulty = 'normal'
): NinjaAction | null {
  if (state.phase === 'finished') return null;
  if (state.trial === 'quickdraw' && state.phase === 'wait') {
    return state.players[0]?.id === botId ? { type: 'SIGNAL_SLASH' } : null;
  }
  if (state.trial === 'quickdraw' && state.phase === 'active') {
    if (state.strikeOrder.includes(botId) || state.falseStarted.includes(botId)) return null;
    return { type: 'ACT' };
  }
  const me = state.players.find((p) => p.id === botId);
  if (!me) return null;
  if (state.trial === 'bamboo') {
    const tol = difficulty === 'smart' ? 0.18 : difficulty === 'normal' ? 0.42 : 0.75;
    if (me.chops < 5 && Math.abs(state.needlePos) <= tol) return { type: 'ACT' };
    return { type: 'TICK_SIM', dtMs: 80 };
  }
  return Math.random() < 0.5 ? { type: 'ACT' } : { type: 'TICK_SIM', dtMs: 80 };
}

export function projectNinja(state: NinjaReflexState) {
  return state;
}
