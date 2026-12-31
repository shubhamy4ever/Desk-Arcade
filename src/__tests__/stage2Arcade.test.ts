import { describe, expect, it } from 'vitest';
import { GAME_PLUGINS } from '../games/registry';
import { createInitialCrocState, projectCroc, reduceCroc } from '../games/crocodile-chomp/logic';
import { createInitialSilentTimerState, projectSilentTimer, reduceSilentTimer } from '../games/silent-timer/logic';
import { createInitialSquaresState, projectSquaresArea, reduceSquaresArea } from '../games/squares-area/logic';
import { createInitialSmileyState, projectSmiley, reduceSmiley } from '../games/smileys-memory/logic';
import { createInitialSushiState, reduceSushiStack } from '../games/sushi-stack/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Stage 2 Arcade Expansion (#56–#67)', () => {
  it('registers at least 67 total games in registry', () => {
    expect(GAME_PLUGINS.length).toBeGreaterThanOrEqual(67);
  });

  it('crocodile-chomp hides trapIndex in projection and snaps on hit', () => {
    const state = createInitialCrocState(PLAYERS, undefined, () => 0.25); // trapIndex = 3
    const view = projectCroc(state) as Record<string, unknown>;
    expect('trapIndex' in view).toBe(false);
    const res = reduceCroc(state, { type: 'PRESS_TOOTH', index: 3 }, 'p1', () => 0.5);
    expect(res.state.lastSnapped).toBe(true);
    expect(res.state.players[0].lives).toBe(2);
  });

  it('silent-timer hides opponent stops during counting and scores closest on reveal', () => {
    let s = createInitialSilentTimerState(PLAYERS, { rounds: 3 }, () => 0.5);
    s = reduceSilentTimer(s, { type: 'STOP', elapsedMs: s.targetMs + 100 }, 'p1').state;
    const view = projectSilentTimer(s, 'p2');
    expect(view.stops).toEqual({});
    s = reduceSilentTimer(s, { type: 'STOP', elapsedMs: s.targetMs + 1200 }, 'p2').state;
    expect(s.phase).toBe('reveal');
    expect(s.lastRoundWinnerId).toBe('p1');
  });

  it('squares-area hides area percentages until reveal', () => {
    let s = createInitialSquaresState(PLAYERS, { rounds: 5 }, () => 0.3);
    expect(projectSquaresArea(s, 'p1').layout.areas).toBeNull();
    s = reduceSquaresArea(s, { type: 'PICK', index: s.layout.largestIndex }, 'p1').state;
    s = reduceSquaresArea(s, { type: 'PICK', index: (s.layout.largestIndex + 1) % 4 }, 'p2').state;
    expect(s.players[0].score).toBe(2);
  });

  it('smileys-memory masks cup owners during shuffle and pick', () => {
    let s = createInitialSmileyState(PLAYERS, () => 0.4);
    s = reduceSmiley(s, { type: 'START_SHUFFLE' }, 'p1').state;
    s = reduceSmiley(s, { type: 'START_PICK' }, 'p1').state;
    expect(projectSmiley(s).cupOrder.every((x) => x === null)).toBe(true);
  });

  it('sushi-stack rewards perfect center drop', () => {
    const s = createInitialSushiState(PLAYERS, { mode: 'timer-45' });
    const next = reduceSushiStack(s, { type: 'DROP', craneX: 0 }, 'p1').state;
    expect(next.lanes[0].perfectStreak).toBe(1);
    expect(next.lanes[0].stack.length).toBe(2);
  });
});
