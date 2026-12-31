import { describe, expect, it } from 'vitest';
import { GAME_PLUGINS } from '../games/registry';
import { createInitialFootballState, reduceFootball } from '../games/football-challenge/logic';
import { createInitialAirHockeyState, reduceAirHockey } from '../games/air-hockey/logic';
import { createInitialPoolState, reducePool } from '../games/pool-billiards/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Stage 4 Sports & Tabletop (#70–#76)', () => {
  it('registers all unique games including Phase 10 & Shadow Stalk Live (77 total)', () => {
    const ids = GAME_PLUGINS.map((g) => g.id);
    expect(ids.length).toBe(77);
    expect(new Set(ids).size).toBe(77);
    expect(ids.includes('phase-10')).toBe(true);
    expect(ids.includes('shadow-stalk-live')).toBe(true);
    expect(ids.includes('dumb-charades')).toBe(false);
  });

  it('football-challenge moves player and ball on SPRINT_DOWN', () => {
    let s = createInitialFootballState(PLAYERS);
    const x0 = s.players[0].x;
    s = reduceFootball(s, { type: 'SPRINT_DOWN', angle: 0 }, 'p1').state;
    expect(s.players[0].x).toBeGreaterThan(x0);
    expect(s.players[0].sprinting).toBe(true);
  });

  it('air-hockey clamps mallet inside player half and scores goals cleanly in both slots', () => {
    let s = createInitialAirHockeyState(PLAYERS);
    s = reduceAirHockey(s, { type: 'MOVE_MALLET', x: 140, y: 10 }, 'p1').state;
    expect(s.mallets[0].y).toBeGreaterThanOrEqual(198);

    // Top goal (scores for bottom player / team 0)
    let topShot = {
      ...createInitialAirHockeyState(PLAYERS),
      puck: { x: 140, y: 18, vx: 0, vy: -240, stuckMs: 0 },
    };
    topShot = reduceAirHockey(topShot, { type: 'STEP_SIM', dtMs: 50 }, 'p1').state;
    expect(topShot.scores[0]).toBe(1);
    expect(topShot.lastGoalSeq).toBeGreaterThan(0);

    // Bottom goal (scores for top player / team 1)
    let botShot = {
      ...createInitialAirHockeyState(PLAYERS),
      puck: { x: 140, y: 342, vx: 0, vy: 240, stuckMs: 0 },
    };
    botShot = reduceAirHockey(botShot, { type: 'STEP_SIM', dtMs: 50 }, 'p1').state;
    expect(botShot.scores[1]).toBe(1);
  });

  it('pool-billiards builds 8-ball-7 desk rack and shoots cue ball', () => {
    let s = createInitialPoolState(PLAYERS, { mode: '8-ball-7' });
    expect(s.balls.length).toBe(8); // cue + 7 rack balls
    s = reducePool(s, { type: 'SHOOT', angle: 0, power: 0.9 }, 'p1').state;
    expect(s.seq).toBe(1);
  });
});

