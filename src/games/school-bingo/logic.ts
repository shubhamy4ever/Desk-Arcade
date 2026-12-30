import { countSquareLines, shuffleArray } from '../../engines/grid/helpers';
import type { GameLogEntry } from '../../types/protocol';
import type { GameEvent, RoomPlayer } from '../../types/protocol';

export type BingoVariant =
  | 'classic-5x5'
  | 'quick-3-line'
  | 'anti-bingo'
  | 'big-6x6'
  | 'mega-7x7'
  | 'pattern';

export type BingoPattern =
  | 'four-corners'
  | 'x-shape'
  | 'plus'
  | 't-shape'
  | 'blackout';

export type BingoTiebreaker = 'caller-wins' | 'shared-tie';

export interface SchoolBingoConfig {
  variant: BingoVariant;
  pattern: BingoPattern;
  chaosPowerUps: boolean;
  showRivalsLetters: boolean;
  tiebreaker: BingoTiebreaker;
}

export const DEFAULT_BINGO_CONFIG: SchoolBingoConfig = {
  variant: 'classic-5x5',
  pattern: 'x-shape',
  chaosPowerUps: false,
  showRivalsLetters: true,
  tiebreaker: 'caller-wins',
};

export interface BingoPlayerInternal {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  grid: (number | null)[][];
  ready: boolean;
  linesCount: number;
  patternComplete: boolean;
  doubleCallLeft: number;
  swapLeft: number;
  eliminated: boolean;
}

export interface BingoPlayerPublic {
  id: string;
  nickname: string;
  color: string;
  emoji: string;
  ready: boolean;
  linesCount: number | null;
  patternComplete: boolean;
  doubleCallLeft: number;
  swapLeft: number;
  eliminated: boolean;
}

export type BingoPhase = 'setup' | 'playing' | 'finished';

export interface SchoolBingoState {
  phase: BingoPhase;
  config: SchoolBingoConfig;
  size: number;
  maxNumber: number;
  targetLines: number;
  letters: string[];
  players: BingoPlayerInternal[];
  calledNumbers: number[];
  currentTurnIndex: number;
  doubleCallActive: boolean;
  doubleCallRemaining: number;
  winnerId: string | null;
  tiedWinnerIds: string[];
  loserId: string | null;
  lastCalledBy: string | null;
  seq: number;
}

export interface SchoolBingoPublicView {
  phase: BingoPhase;
  config: SchoolBingoConfig;
  size: number;
  maxNumber: number;
  targetLines: number;
  letters: string[];
  myGrid: (number | null)[][];
  myMarked: boolean[][];
  myLineInfo: ReturnType<typeof countSquareLines>;
  myReady: boolean;
  myDoubleCallLeft: number;
  mySwapLeft: number;
  players: BingoPlayerPublic[];
  calledNumbers: number[];
  currentTurnPlayerId: string | null;
  doubleCallRemaining: number;
  winnerId: string | null;
  tiedWinnerIds: string[];
  loserId: string | null;
  lastCalledBy: string | null;
}

export type SchoolBingoAction =
  | { type: 'SET_CELL'; r: number; c: number; value: number }
  | { type: 'CLEAR_GRID' }
  | { type: 'AUTO_FILL' }
  | { type: 'READY' }
  | { type: 'CALL_NUMBER'; number: number }
  | { type: 'USE_DOUBLE_CALL' }
  | { type: 'USE_SWAP'; r1: number; c1: number; r2: number; c2: number };

export function getVariantMeta(variant: BingoVariant): {
  size: number;
  targetLines: number;
  letters: string[];
  label: string;
} {
  switch (variant) {
    case 'quick-3-line':
      return { size: 5, targetLines: 3, letters: ['B', 'I', 'N'], label: 'Quick 3-Line' };
    case 'anti-bingo':
      return {
        size: 5,
        targetLines: 5,
        letters: ['B', 'I', 'N', 'G', 'O'],
        label: 'Anti-Bingo',
      };
    case 'big-6x6':
      return {
        size: 6,
        targetLines: 6,
        letters: ['B', 'I', 'N', 'G', 'O', '!'],
        label: 'Big 6×6',
      };
    case 'mega-7x7':
      return {
        size: 7,
        targetLines: 7,
        letters: ['B', 'I', 'N', 'G', 'O', 'X', '!'],
        label: 'Mega 7×7',
      };
    case 'pattern':
      return {
        size: 5,
        targetLines: 1,
        letters: ['P', 'A', 'T', 'T', 'N'],
        label: 'Pattern 5×5',
      };
    case 'classic-5x5':
    default:
      return {
        size: 5,
        targetLines: 5,
        letters: ['B', 'I', 'N', 'G', 'O'],
        label: 'Classic 5×5',
      };
  }
}

export function getPatternCells(pattern: BingoPattern, size = 5): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  const mid = Math.floor(size / 2);
  switch (pattern) {
    case 'four-corners':
      return [
        [0, 0],
        [0, size - 1],
        [size - 1, 0],
        [size - 1, size - 1],
      ];
    case 'x-shape':
      for (let i = 0; i < size; i++) {
        cells.push([i, i]);
        if (i !== size - 1 - i) cells.push([i, size - 1 - i]);
      }
      return cells;
    case 'plus':
      for (let i = 0; i < size; i++) {
        cells.push([mid, i]);
        if (i !== mid) cells.push([i, mid]);
      }
      return cells;
    case 't-shape':
      for (let c = 0; c < size; c++) cells.push([0, c]);
      for (let r = 1; r < size; r++) cells.push([r, mid]);
      return cells;
    case 'blackout':
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) cells.push([r, c]);
      }
      return cells;
  }
}

function makeEmptyGrid(size: number): (number | null)[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => null));
}

export function makeShuffledGrid(size: number, rng: () => number = Math.random): number[][] {
  const nums = shuffleArray(
    Array.from({ length: size * size }, (_, i) => i + 1),
    rng
  );
  return Array.from({ length: size }, (_, r) => nums.slice(r * size, (r + 1) * size));
}

function isGridComplete(grid: (number | null)[][], maxNumber: number): boolean {
  const seen = new Set<number>();
  for (const row of grid) {
    for (const val of row) {
      if (val === null || val < 1 || val > maxNumber || seen.has(val)) return false;
      seen.add(val);
    }
  }
  return seen.size === maxNumber;
}

function computeMarked(grid: (number | null)[][], calledSet: Set<number>): boolean[][] {
  return grid.map((row) => row.map((v) => v !== null && calledSet.has(v)));
}

function evaluatePlayerProgress(
  player: BingoPlayerInternal,
  calledSet: Set<number>,
  config: SchoolBingoConfig,
  size: number
): { linesCount: number; patternComplete: boolean } {
  const marked = computeMarked(player.grid, calledSet);
  const lineInfo = countSquareLines(marked);
  if (config.variant === 'pattern') {
    const req = getPatternCells(config.pattern, size);
    const complete = req.every(([r, c]) => marked[r]?.[c]);
    return { linesCount: lineInfo.total, patternComplete: complete };
  }
  return { linesCount: lineInfo.total, patternComplete: false };
}

export function createInitialSchoolBingoState(
  roomPlayers: RoomPlayer[],
  config: SchoolBingoConfig = DEFAULT_BINGO_CONFIG
): SchoolBingoState {
  const safeConfig: SchoolBingoConfig = {
    ...DEFAULT_BINGO_CONFIG,
    ...config,
  };
  const meta = getVariantMeta(safeConfig.variant);
  const players: BingoPlayerInternal[] = roomPlayers.map((p) => ({
    id: p.playerId,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    grid: makeEmptyGrid(meta.size),
    ready: false,
    linesCount: 0,
    patternComplete: false,
    doubleCallLeft: safeConfig.chaosPowerUps ? 1 : 0,
    swapLeft: safeConfig.chaosPowerUps ? 1 : 0,
    eliminated: false,
  }));

  return {
    phase: 'setup',
    config: safeConfig,
    size: meta.size,
    maxNumber: meta.size * meta.size,
    targetLines: meta.targetLines,
    letters: meta.letters,
    players,
    calledNumbers: [],
    currentTurnIndex: 0,
    doubleCallActive: false,
    doubleCallRemaining: 0,
    winnerId: null,
    tiedWinnerIds: [],
    loserId: null,
    lastCalledBy: null,
    seq: 0,
  };
}

export function reduceSchoolBingo(
  state: SchoolBingoState,
  action: SchoolBingoAction,
  senderPlayerId: string,
  now = Date.now()
): { state: SchoolBingoState; events?: GameEvent[]; error?: string } {
  if (state.phase === 'finished' || state.winnerId) {
    return { state, error: 'Match is already finished.' };
  }

  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };
  const player = state.players[pIdx];

  if (state.phase === 'setup') {
    if (action.type === 'AUTO_FILL') {
      if (player.ready) return { state, error: 'Already marked Ready.' };
      const players = state.players.map((p, i) =>
        i === pIdx ? { ...p, grid: makeShuffledGrid(state.size) } : p
      );
      return { state: { ...state, players, seq: state.seq + 1 } };
    }

    if (action.type === 'CLEAR_GRID') {
      if (player.ready) return { state, error: 'Already marked Ready.' };
      const players = state.players.map((p, i) =>
        i === pIdx ? { ...p, grid: makeEmptyGrid(state.size) } : p
      );
      return { state: { ...state, players, seq: state.seq + 1 } };
    }

    if (action.type === 'SET_CELL') {
      if (player.ready) return { state, error: 'Already marked Ready.' };
      const { r, c, value } = action;
      if (
        !Number.isInteger(r) ||
        !Number.isInteger(c) ||
        r < 0 ||
        r >= state.size ||
        c < 0 ||
        c >= state.size
      ) {
        return { state, error: 'Cell out of bounds.' };
      }
      if (!Number.isInteger(value) || value < 1 || value > state.maxNumber) {
        return { state, error: `Number must be 1–${state.maxNumber}.` };
      }
      const nextGrid = player.grid.map((row) => [...row]);
      // Move existing number if already placed elsewhere on this player's grid
      for (let rr = 0; rr < state.size; rr++) {
        for (let cc = 0; cc < state.size; cc++) {
          if (nextGrid[rr][cc] === value) nextGrid[rr][cc] = null;
        }
      }
      nextGrid[r][c] = value;
      const players = state.players.map((p, i) =>
        i === pIdx ? { ...p, grid: nextGrid } : p
      );
      return { state: { ...state, players, seq: state.seq + 1 } };
    }

    if (action.type === 'READY') {
      if (!isGridComplete(player.grid, state.maxNumber)) {
        return { state, error: `Fill all ${state.maxNumber} cells (or tap Auto-Fill) first.` };
      }
      const players = state.players.map((p, i) =>
        i === pIdx ? { ...p, ready: true } : p
      );
      const allReady = players.every((p) => p.ready);
      const seq = state.seq + 1;
      return {
        state: {
          ...state,
          players,
          phase: allReady ? 'playing' : 'setup',
          seq,
        },
        events: allReady
          ? [
              {
                id: `bingo_start_${seq}_${now}`,
                type: 'BINGO_ALL_READY',
                timestamp: now,
              },
            ]
          : undefined,
      };
    }

    return { state, error: 'Finish grid setup first.' };
  }

  // Playing phase
  if (action.type === 'USE_SWAP') {
    if (!state.config.chaosPowerUps || player.swapLeft <= 0) {
      return { state, error: 'No Swap power-up left.' };
    }
    const { r1, c1, r2, c2 } = action;
    if (
      [r1, c1, r2, c2].some((x) => !Number.isInteger(x) || x < 0 || x >= state.size) ||
      (r1 === r2 && c1 === c2)
    ) {
      return { state, error: 'Pick two distinct uncrossed cells.' };
    }
    const calledSet = new Set(state.calledNumbers);
    const v1 = player.grid[r1][c1];
    const v2 = player.grid[r2][c2];
    if (v1 === null || v2 === null || calledSet.has(v1) || calledSet.has(v2)) {
      return { state, error: 'Only uncrossed numbers can be swapped.' };
    }
    const nextGrid = player.grid.map((row) => [...row]);
    nextGrid[r1][c1] = v2;
    nextGrid[r2][c2] = v1;
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, grid: nextGrid, swapLeft: p.swapLeft - 1 } : p
    );
    const seq = state.seq + 1;
    return {
      state: { ...state, players, seq },
      events: [
        {
          id: `bingo_swap_${seq}_${now}`,
          type: 'BINGO_SWAP',
          payload: { playerId: player.id },
          timestamp: now,
        },
      ],
    };
  }

  // Turn-restricted actions
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== senderPlayerId) {
    return { state, error: 'Not your turn.' };
  }

  if (action.type === 'USE_DOUBLE_CALL') {
    if (!state.config.chaosPowerUps || activePlayer.doubleCallLeft <= 0) {
      return { state, error: 'No Double Call power-up left.' };
    }
    if (state.doubleCallActive) {
      return { state, error: 'Double Call is already active.' };
    }
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, doubleCallLeft: p.doubleCallLeft - 1 } : p
    );
    const seq = state.seq + 1;
    return {
      state: {
        ...state,
        players,
        doubleCallActive: true,
        doubleCallRemaining: 2,
        seq,
      },
      events: [
        {
          id: `bingo_dc_${seq}_${now}`,
          type: 'BINGO_DOUBLE_CALL',
          payload: { playerId: player.id },
          timestamp: now,
        },
      ],
    };
  }

  if (action.type === 'CALL_NUMBER') {
    const num = action.number;
    if (!Number.isInteger(num) || num < 1 || num > state.maxNumber) {
      return { state, error: `Pick a number between 1 and ${state.maxNumber}.` };
    }
    if (state.calledNumbers.includes(num)) {
      return { state, error: `${num} has already been called.` };
    }

    const calledNumbers = [...state.calledNumbers, num];
    const calledSet = new Set(calledNumbers);

    const players = state.players.map((p) => {
      const prog = evaluatePlayerProgress(p, calledSet, state.config, state.size);
      return {
        ...p,
        linesCount: prog.linesCount,
        patternComplete: prog.patternComplete,
      };
    });

    const seq = state.seq + 1;
    const events: GameEvent[] = [
      {
        id: `bingo_call_${seq}_${now}`,
        type: 'BINGO_CALL',
        payload: { playerId: senderPlayerId, number: num },
        timestamp: now,
      },
    ];

    // Check winners / anti-bingo loser
    const finishers = players.filter((p) =>
      state.config.variant === 'pattern'
        ? p.patternComplete
        : p.linesCount >= state.targetLines
    );

    if (finishers.length > 0) {
      if (state.config.variant === 'anti-bingo') {
        const loser =
          finishers.find((p) => p.id === senderPlayerId) || finishers[0];
        const survivors = players
          .filter((p) => p.id !== loser.id)
          .sort((a, b) => a.linesCount - b.linesCount);
        const winner = survivors[0] || players[0];
        events.push({
          id: `bingo_anti_${seq}_${now}`,
          type: 'BINGO_ANTI_LOSS',
          payload: { loserId: loser.id, winnerId: winner.id },
          timestamp: now,
        });
        return {
          state: {
            ...state,
            phase: 'finished',
            players: players.map((p) =>
              p.id === loser.id ? { ...p, eliminated: true } : p
            ),
            calledNumbers,
            lastCalledBy: senderPlayerId,
            loserId: loser.id,
            winnerId: winner.id,
            tiedWinnerIds: [],
            doubleCallActive: false,
            doubleCallRemaining: 0,
            seq,
          },
          events,
        };
      }

      const callerFinished = finishers.find((p) => p.id === senderPlayerId);
      let winnerId: string;
      let tiedWinnerIds: string[] = [];

      if (finishers.length > 1 && state.config.tiebreaker === 'shared-tie') {
        tiedWinnerIds = finishers.map((p) => p.id);
        winnerId = callerFinished?.id || finishers[0].id;
      } else {
        winnerId = callerFinished?.id || finishers[0].id;
        tiedWinnerIds = [winnerId];
      }

      events.push({
        id: `bingo_win_${seq}_${now}`,
        type: 'BINGO_WIN',
        payload: { winnerId, tiedWinnerIds },
        timestamp: now,
      });

      return {
        state: {
          ...state,
          phase: 'finished',
          players,
          calledNumbers,
          lastCalledBy: senderPlayerId,
          winnerId,
          tiedWinnerIds,
          doubleCallActive: false,
          doubleCallRemaining: 0,
          seq,
        },
        events,
      };
    }

    // Continue playing: respect Double Call extra pick
    let nextTurnIndex = state.currentTurnIndex;
    let doubleCallActive = state.doubleCallActive;
    let doubleCallRemaining = state.doubleCallRemaining;

    if (doubleCallActive && doubleCallRemaining > 1 && calledNumbers.length < state.maxNumber) {
      doubleCallRemaining -= 1;
    } else {
      doubleCallActive = false;
      doubleCallRemaining = 0;
      nextTurnIndex = (state.currentTurnIndex + 1) % players.length;
    }

    return {
      state: {
        ...state,
        players,
        calledNumbers,
        currentTurnIndex: nextTurnIndex,
        doubleCallActive,
        doubleCallRemaining,
        lastCalledBy: senderPlayerId,
        seq,
      },
      events,
    };
  }

  return { state, error: 'Unknown action.' };
}

export function projectSchoolBingo(
  state: SchoolBingoState,
  playerId: string
): SchoolBingoPublicView {
  const me = state.players.find((p) => p.id === playerId) || state.players[0];
  const calledSet = new Set(state.calledNumbers);
  const myMarked = me ? computeMarked(me.grid, calledSet) : [];
  const myLineInfo = me
    ? countSquareLines(myMarked)
    : { total: 0, rows: [], cols: [], diagMain: false, diagAnti: false };

  // SECURITY: Never send opponents' grid numbers over the wire!
  const players: BingoPlayerPublic[] = state.players.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    color: p.color,
    emoji: p.emoji,
    ready: p.ready,
    linesCount:
      p.id === playerId || state.config.showRivalsLetters || state.phase === 'finished'
        ? p.linesCount
        : null,
    patternComplete: p.patternComplete,
    doubleCallLeft: p.doubleCallLeft,
    swapLeft: p.swapLeft,
    eliminated: p.eliminated,
  }));

  return {
    phase: state.phase,
    config: state.config,
    size: state.size,
    maxNumber: state.maxNumber,
    targetLines: state.targetLines,
    letters: state.letters,
    myGrid: me ? me.grid : makeEmptyGrid(state.size),
    myMarked,
    myLineInfo,
    myReady: me?.ready ?? false,
    myDoubleCallLeft: me?.doubleCallLeft ?? 0,
    mySwapLeft: me?.swapLeft ?? 0,
    players,
    calledNumbers: state.calledNumbers,
    currentTurnPlayerId:
      state.phase === 'playing' ? state.players[state.currentTurnIndex]?.id ?? null : null,
    doubleCallRemaining: state.doubleCallRemaining,
    winnerId: state.winnerId,
    tiedWinnerIds: state.tiedWinnerIds,
    loserId: state.loserId,
    lastCalledBy: state.lastCalledBy,
  };
}

export function formatBingoLog(events: GameEvent[], state: SchoolBingoState): GameLogEntry[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const out: GameLogEntry[] = [];
  for (const evt of events) {
    if (evt.type === 'BINGO_ALL_READY') {
      out.push({
        id: `log_${evt.id}`,
        text: 'All boards locked! Calling begins.',
        tone: 'info',
        timestamp: evt.timestamp,
      });
    } else if (evt.type === 'BINGO_CALL') {
      const p = evt.payload as { playerId?: string; number?: number };
      const actor = p?.playerId ? byId.get(p.playerId) : undefined;
      out.push({
        id: `log_${evt.id}`,
        text: `${actor?.nickname ?? 'Player'} called #${p?.number}`,
        tone: 'neutral',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: evt.timestamp,
      });
    } else if (evt.type === 'BINGO_DOUBLE_CALL') {
      const p = evt.payload as { playerId?: string };
      const actor = p?.playerId ? byId.get(p.playerId) : undefined;
      out.push({
        id: `log_${evt.id}`,
        text: `⚡ ${actor?.nickname ?? 'Player'} activated Double Call!`,
        tone: 'warning',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: evt.timestamp,
      });
    } else if (evt.type === 'BINGO_SWAP') {
      const p = evt.payload as { playerId?: string };
      const actor = p?.playerId ? byId.get(p.playerId) : undefined;
      out.push({
        id: `log_${evt.id}`,
        text: `🔀 ${actor?.nickname ?? 'Player'} secretly swapped 2 cells!`,
        tone: 'warning',
        actorName: actor?.nickname,
        actorColor: actor?.color,
        timestamp: evt.timestamp,
      });
    } else if (evt.type === 'BINGO_ANTI_LOSS') {
      const p = evt.payload as { loserId?: string; winnerId?: string };
      const loser = p?.loserId ? byId.get(p.loserId) : undefined;
      const winner = p?.winnerId ? byId.get(p.winnerId) : undefined;
      out.push({
        id: `log_${evt.id}`,
        text: `💀 ${loser?.nickname ?? 'Player'} hit BINGO first & lost! ${winner?.nickname ?? 'Winner'} wins!`,
        tone: 'danger',
        actorName: winner?.nickname,
        actorColor: winner?.color,
        timestamp: evt.timestamp,
      });
    }
  }
  return out;
}

