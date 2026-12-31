import type { GamePlugin } from '../types';
import {
  DEFAULT_BINGO_CONFIG,
  createInitialSchoolBingoState,
  formatBingoLog,
  projectSchoolBingo,
  reduceSchoolBingo,
  type SchoolBingoAction,
  type SchoolBingoConfig,
  type SchoolBingoPublicView,
  type SchoolBingoState,
} from './logic';
import { SchoolBingoBoard } from './SchoolBingoBoard';
import { SchoolBingoSettings } from './SchoolBingoSettings';

export const schoolBingoPlugin: GamePlugin<
  SchoolBingoState,
  SchoolBingoPublicView,
  SchoolBingoAction,
  SchoolBingoConfig
> = {
  id: 'school-bingo',
  name: 'School Bingo',
  tagline: 'Secret grids, rapid line calls, Anti-Bingo & Pattern modes',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Build your secret numbered grid (manual tap or Auto-Fill/Shuffle) and tap Ready.',
    'Players take turns calling an uncrossed number — it crosses off on everyone’s board.',
    'Classic 5×5: first to 5 lines (B-I-N-G-O) wins. Also supports Quick 3-Line, Anti-Bingo, 6×6, 7×7 & Pattern.',
    'Enable Chaos Power-Ups for 1× Double Call and 1× Swap 2 uncrossed cells.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🔢',
  accentColor: '#FBBF24',
  defaultConfig: DEFAULT_BINGO_CONFIG,
  createInitialState: createInitialSchoolBingoState,
  reduce: (state, action, senderPlayerId) =>
    reduceSchoolBingo(state, action, senderPlayerId),
  projectForPlayer: projectSchoolBingo,
  getWinnerId: (state) => state.winnerId,
  getCurrentTurnPlayerId: (state) =>
    state.phase === 'playing' ? state.players[state.currentTurnIndex]?.id ?? null : null,
  getBotMove: (state, botPlayerId) => {
    const p = state.players.find((x) => x.id === botPlayerId);
    if (!p) return null;
    if (state.phase === 'setup') {
      const filled = p.grid.every((row) => row.every((v) => v !== null));
      return filled ? { type: 'READY' } : { type: 'AUTO_FILL' };
    }
    if (state.phase === 'playing' && state.players[state.currentTurnIndex]?.id === botPlayerId) {
      const called = new Set(state.calledNumbers);
      const options = Array.from({ length: state.maxNumber }, (_, i) => i + 1).filter(
        (n) => !called.has(n)
      );
      if (options.length === 0) return null;
      return {
        type: 'CALL_NUMBER',
        number: options[Math.floor(Math.random() * options.length)],
      };
    }
    return null;
  },
  getAutoMove: (state, playerId) => {
    if (state.phase !== 'playing') return null;
    if (state.players[state.currentTurnIndex]?.id !== playerId) return null;
    const called = new Set(state.calledNumbers);
    for (let n = 1; n <= state.maxNumber; n++) {
      if (!called.has(n)) return { type: 'CALL_NUMBER', number: n };
    }
    return null;
  },
  getRankings: (state) =>
    [...state.players]
      .sort((a, b) =>
        state.config.variant === 'anti-bingo'
          ? a.linesCount - b.linesCount
          : b.linesCount - a.linesCount
      )
      .map((p) => p.id),
  describeAction: (_prev, action, next) => {
    switch (action.type) {
      case 'CALL_NUMBER':
        return {
          verb: next.winnerId ? `called ${action.number} — BINGO!` : `called ${action.number}`,
          tone: next.winnerId ? 'good' : 'special',
        };
      case 'USE_DOUBLE_CALL':
        return { verb: 'activated Double Call!', tone: 'special' };
      case 'USE_SWAP':
        return { verb: 'swapped 2 grid cells', tone: 'special' };
      case 'READY':
        return { verb: 'locked grid (Ready)', tone: 'good' };
      case 'AUTO_FILL':
        return { verb: 'auto-filled grid', tone: 'neutral' };
      default:
        return null;
    }
  },
  formatLog: formatBingoLog,
  renderBoard: SchoolBingoBoard,
  renderSettings: SchoolBingoSettings,
};

