import type { GameEvent, RoomPlayer } from '../../types/protocol';

export type HandCricketMode = '1-wicket' | '1-over' | '2-overs' | '3-overs';

export interface HandCricketConfig {
  mode: HandCricketMode;
}

export const DEFAULT_HC_CONFIG: HandCricketConfig = { mode: '1-over' };

export interface HandCricketState {
  config: HandCricketConfig;
  phase: 'toss' | 'play' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string }>;
  battingId: string;
  bowlingId: string;
  innings: 1 | 2;
  target: number | null;
  score: number;
  ballsBowled: number;
  maxBalls: number;
  wickets: number;
  maxWickets: number;
  pendingPicks: Record<string, number>;
  lastReveal: { batPick: number; bowlPick: number; outcome: string } | null;
  winnerId: string | null;
  seq: number;
}

export interface HandCricketPublicView {
  config: HandCricketConfig;
  phase: HandCricketState['phase'];
  players: HandCricketState['players'];
  battingId: string;
  bowlingId: string;
  innings: 1 | 2;
  target: number | null;
  score: number;
  ballsBowled: number;
  maxBalls: number;
  wickets: number;
  maxWickets: number;
  myLockedPick: number | null;
  lockedPlayerIds: string[];
  lastReveal: HandCricketState['lastReveal'];
  winnerId: string | null;
}

export type HandCricketAction =
  | { type: 'PICK'; value: number } // 1..6
  | { type: 'TOSS_CHOICE'; choice: 'bat' | 'bowl' };

function modeLimits(mode: HandCricketMode): { maxBalls: number; maxWickets: number } {
  switch (mode) {
    case '1-wicket': return { maxBalls: 60, maxWickets: 1 };
    case '2-overs': return { maxBalls: 12, maxWickets: 3 };
    case '3-overs': return { maxBalls: 18, maxWickets: 3 };
    case '1-over':
    default: return { maxBalls: 6, maxWickets: 2 };
  }
}

export function createInitialHandCricketState(
  roomPlayers: RoomPlayer[],
  config: HandCricketConfig = DEFAULT_HC_CONFIG
): HandCricketState {
  const safe: HandCricketConfig = { ...DEFAULT_HC_CONFIG, ...config };
  const pair = roomPlayers.slice(0, 2);
  const { maxBalls, maxWickets } = modeLimits(safe.mode);
  return {
    config: safe,
    phase: 'toss',
    players: pair.map((p) => ({ id: p.playerId, nickname: p.nickname, color: p.color, emoji: p.emoji })),
    battingId: pair[0].playerId,
    bowlingId: pair[1].playerId,
    innings: 1,
    target: null,
    score: 0,
    ballsBowled: 0,
    maxBalls,
    wickets: 0,
    maxWickets,
    pendingPicks: {},
    lastReveal: null,
    winnerId: null,
    seq: 0,
  };
}

export function reduceHandCricket(
  state: HandCricketState,
  action: HandCricketAction,
  senderPlayerId: string,
  now = Date.now()
): { state: HandCricketState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Match finished.' };

  if (action.type === 'TOSS_CHOICE') {
    if (state.phase !== 'toss') return { state, error: 'Toss already done.' };
    const [p0, p1] = state.players;
    const battingId = action.choice === 'bat' ? senderPlayerId : senderPlayerId === p0.id ? p1.id : p0.id;
    const bowlingId = battingId === p0.id ? p1.id : p0.id;
    return {
      state: { ...state, phase: 'play', battingId, bowlingId, seq: state.seq + 1 },
    };
  }

  if (state.phase !== 'play') return { state, error: 'Finish toss first.' };
  const v = action.value;
  if (!Number.isInteger(v) || v < 1 || v > 6) return { state, error: 'Pick 1 to 6.' };
  if (state.pendingPicks[senderPlayerId] !== undefined) {
    return { state, error: 'Already locked in!' };
  }

  const pendingPicks = { ...state.pendingPicks, [senderPlayerId]: v };
  const batPick = pendingPicks[state.battingId];
  const bowlPick = pendingPicks[state.bowlingId];

  if (batPick === undefined || bowlPick === undefined) {
    return { state: { ...state, pendingPicks, seq: state.seq + 1 } };
  }

  // Reveal simultaneously!
  const isOut = batPick === bowlPick;
  const ballsBowled = state.ballsBowled + 1;
  const wickets = state.wickets + (isOut ? 1 : 0);
  const score = state.score + (isOut ? 0 : batPick);
  const outcome = isOut ? `OUT! Both picked ${batPick}` : `+${batPick} runs! (Bat ${batPick} vs Bowl ${bowlPick})`;
  const lastReveal = { batPick, bowlPick, outcome };
  const seq = state.seq + 1;

  if (state.innings === 2 && state.target !== null && score >= state.target) {
    return {
      state: {
        ...state,
        phase: 'finished',
        score,
        ballsBowled,
        wickets,
        pendingPicks: {},
        lastReveal,
        winnerId: state.battingId,
        seq,
      },
      events: [{ id: `hc_${seq}_${now}`, type: 'HC_WIN', payload: { winnerId: state.battingId }, timestamp: now }],
    };
  }

  const inningsOver = wickets >= state.maxWickets || ballsBowled >= state.maxBalls;
  if (inningsOver) {
    if (state.innings === 1) {
      return {
        state: {
          ...state,
          innings: 2,
          target: score + 1,
          battingId: state.bowlingId,
          bowlingId: state.battingId,
          score: 0,
          ballsBowled: 0,
          wickets: 0,
          pendingPicks: {},
          lastReveal: { batPick, bowlPick, outcome: `${outcome} · Target set: ${score + 1}!` },
          seq,
        },
      };
    }
    const winnerId = score >= (state.target ?? 1) ? state.battingId : state.bowlingId;
    return {
      state: {
        ...state,
        phase: 'finished',
        score,
        ballsBowled,
        wickets,
        pendingPicks: {},
        lastReveal,
        winnerId,
        seq,
      },
    };
  }

  return {
    state: { ...state, score, ballsBowled, wickets, pendingPicks: {}, lastReveal, seq },
  };
}

export function projectHandCricket(state: HandCricketState, playerId: string): HandCricketPublicView {
  // SECURITY: Never leak opponent's pending pick before both lock in!
  return {
    config: state.config,
    phase: state.phase,
    players: state.players,
    battingId: state.battingId,
    bowlingId: state.bowlingId,
    innings: state.innings,
    target: state.target,
    score: state.score,
    ballsBowled: state.ballsBowled,
    maxBalls: state.maxBalls,
    wickets: state.wickets,
    maxWickets: state.maxWickets,
    myLockedPick: state.pendingPicks[playerId] ?? null,
    lockedPlayerIds: Object.keys(state.pendingPicks),
    lastReveal: state.lastReveal,
    winnerId: state.winnerId,
  };
}
