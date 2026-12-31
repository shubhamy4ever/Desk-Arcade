import { describe, expect, it } from 'vitest';
import { createInitialFootballState, reduceFootball } from '../games/football-challenge/logic';
import { createInitialAirHockeyState, reduceAirHockey } from '../games/air-hockey/logic';
import { createInitialPingPongState, reducePingPong } from '../games/ping-pong/logic';
import { createInitialBallPushState, reduceBallPush } from '../games/ball-push/logic';
import { createInitialPinballState, reducePinball } from '../games/pinball/logic';
import { MINIGOLF_HOLES } from '../data/minigolf-holes';
import { createInitialMiniGolfState, reduceMiniGolf } from '../games/mini-golf/logic';
import { createInitialPoolState, reducePool } from '../games/pool-billiards/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Mini Games Batch 3 (#15–#21)', () => {
  it('football-challenge sprints, releases to spin clockwise, and scores goals', () => {
    let s = createInitialFootballState(PLAYERS, { targetGoals: 3 });
    const a0 = s.players[0].angle;
    s = reduceFootball(s, { type: 'STEP_SIM', dtMs: 50 }, 'p1').state;
    expect(s.players[0].angle).toBeGreaterThan(a0);

    s = reduceFootball(s, { type: 'SPRINT_DOWN', angle: 0 }, 'p1').state;
    expect(s.players[0].sprinting).toBe(true);
    s = reduceFootball(s, { type: 'SPRINT_UP' }, 'p1').state;
    expect(s.players[0].sprinting).toBe(false);

    // Place ball entering right goal mouth and step
    s = { ...s, ball: { x: 315, y: 110, vx: 200, vy: 0 } };
    s = reduceFootball(s, { type: 'STEP_SIM', dtMs: 50 }, 'p1').state;
    expect(s.scores[0]).toBe(1);
    expect(s.lastGoalSeq).toBeGreaterThan(0);
    expect(s.scorePauseMs).toBeGreaterThan(0);
    expect(s.scoreOverlay).toBeTruthy();
  });

  it('air-hockey clamps mallets to halves and bounces puck cleanly', () => {
    let s = createInitialAirHockeyState(PLAYERS, { targetGoals: 5 });
    s = reduceAirHockey(s, { type: 'MOVE_MALLET', x: 140, y: 0 }, 'p1').state;
    expect(s.mallets[0].y).toBeGreaterThanOrEqual(198);
    s = reduceAirHockey(s, { type: 'MOVE_MALLET', x: 140, y: 360 }, 'p2').state;
    expect(s.mallets[1].y).toBeLessThanOrEqual(162);

    // Force puck into top goal slot
    s = { ...s, puck: { x: 140, y: 12, vx: 0, vy: -300, stuckMs: 0 } };
    s = reduceAirHockey(s, { type: 'STEP_SIM', dtMs: 33 }, 'p1').state;
    expect(s.scores[0]).toBe(1);
  });

  it('ping-pong accelerates ball by +7% on paddle hit and increments rallyCount', () => {
    let s = createInitialPingPongState(PLAYERS, { targetPts: 7 });
    // Position ball just above bottom paddle moving down into it
    s = {
      ...s,
      ball: { x: 140, y: 290, vx: 0, vy: 200 },
      paddles: s.paddles.map((p) => (p.team === 0 ? { ...p, x: 140 } : p)),
    };
    const spdBefore = Math.hypot(s.ball.vx, s.ball.vy);
    s = reducePingPong(s, { type: 'STEP_SIM', dtMs: 33 }, 'p1').state;
    const spdAfter = Math.hypot(s.ball.vx, s.ball.vy);
    expect(s.rallyCount).toBe(1);
    expect(s.ball.vy).toBeLessThan(0);
    expect(spdAfter).toBeCloseTo(spdBefore * 1.07, 1);
  });

  it('ball-push enforces 0.22s fire cooldown and spawns 2.5x power orbs', () => {
    let s = createInitialBallPushState(PLAYERS);
    s = reduceBallPush(s, { type: 'FIRE', power: 2.5 }, 'p1').state;
    expect(s.orbs.length).toBe(1);
    expect(s.orbs[0].power).toBe(2.5);

    // Immediate second fire within cooldown ignored
    const prevNextOrbId = s.nextOrbId;
    s = reduceBallPush(s, { type: 'FIRE', power: 1 }, 'p1').state;
    expect(s.nextOrbId).toBe(prevNextOrbId);

    // Advance past 220ms cooldown (clamp dt <= 80ms per step)
    for (let i = 0; i < 4; i++) {
      s = reduceBallPush(s, { type: 'STEP_SIM', dtMs: 70 }, 'p1').state;
    }
    s = reduceBallPush(s, { type: 'FIRE', power: 1 }, 'p1').state;
    expect(s.nextOrbId).toBe(prevNextOrbId + 1);
    expect(s.orbs.some((o) => o.id === prevNextOrbId && o.power === 1)).toBe(true);
  });

  it('pinball toggles flippers and triggers MULTIBALL at 8 bumper hits', () => {
    let s = createInitialPinballState(PLAYERS);
    s = reducePinball(s, { type: 'FLIP_DOWN' }, 'p1').state;
    expect(s.players[0].flipperHeld).toBe(true);
    s = reducePinball(s, { type: 'FLIP_UP' }, 'p1').state;
    expect(s.players[0].flipperHeld).toBe(false);

    // Simulate 8th bumper hit right beside center bumper
    s = {
      ...s,
      bumperHits: 7,
      balls: [{ id: 1, x: 150, y: 125, vx: 0, vy: 120 }],
    };
    s = reducePinball(s, { type: 'STEP_SIM', dtMs: 33 }, 'p1').state;
    expect(s.bumperHits).toBe(8);
    expect(s.multiballFlash).toBe(true);
    expect(s.balls.length).toBe(2);
  });

  it('mini-golf loads 5 handcrafted holes with sand, water, and moving gates', () => {
    expect(MINIGOLF_HOLES.length).toBe(5);
    expect(MINIGOLF_HOLES.some((h) => h.sand.length > 0)).toBe(true);
    expect(MINIGOLF_HOLES.some((h) => h.water.length > 0)).toBe(true);
    expect(MINIGOLF_HOLES.some((h) => Boolean(h.gate))).toBe(true);

    let s = createInitialMiniGolfState(PLAYERS, { holeCount: 5 });
    s = reduceMiniGolf(s, { type: 'PUTT', angle: 0, power: 0.8 }, 'p1').state;
    expect(s.players[0].strokes).toBe(1);
    expect(s.players[0].vx).toBeGreaterThan(0);

    // Water hazard adds penalty stroke & resets position
    const h3 = MINIGOLF_HOLES[2];
    s = {
      ...s,
      holeIndex: 2,
      players: s.players.map((p, i) =>
        i === 0 ? { ...p, x: h3.water[0].x + 10, y: h3.water[0].y + 10, vx: 20, vy: 0, lastX: 54, lastY: 60, strokes: 1, totalStrokes: 1, sunk: false } : p
      ),
    };
    s = reduceMiniGolf(s, { type: 'STEP_SIM', dtMs: 33 }, 'p1').state;
    expect(s.players[0].x).toBe(54);
    expect(s.players[0].y).toBe(60);
    expect(s.players[0].strokes).toBe(2);
  });

  it('pool-billiards supports color-pool (3 per player), 8-ball-7, scratch respawn, and extra turn', () => {
    const colorState = createInitialPoolState(PLAYERS);
    expect(colorState.config.mode).toBe('color-pool');
    expect(colorState.balls.length).toBe(1 + PLAYERS.length * 3); // cue + 6 colored

    const eightState = createInitialPoolState(PLAYERS, { mode: '8-ball-7' });
    expect(eightState.balls.length).toBe(8);

    // Scratch directly into top-left pocket -> cue respawns & turn switches
    let s = {
      ...colorState,
      balls: colorState.balls.map((b) => (b.id === 0 ? { ...b, x: 24, y: 24 } : b)),
    };
    s = reducePool(s, { type: 'SHOOT', angle: (-3 * Math.PI) / 4, power: 0.5 }, 'p1').state;
    const cue = s.balls.find((b) => b.id === 0)!;
    expect(cue.x).toBe(74);
    expect(cue.y).toBe(100);
    expect(s.turnIndex).toBe(1);

    // Pot own colored ball cleanly (outside pocket radius before shot) -> extra turn kept
    let s2 = createInitialPoolState(PLAYERS);
    const ownBall = s2.balls.find((b) => b.ownerId === 'p1')!;
    s2 = {
      ...s2,
      balls: s2.balls.map((b) => {
        if (b.id === 0) return { ...b, x: 240, y: 48 };
        if (b.id === ownBall.id) return { ...b, x: 280, y: 28 };
        return { ...b, x: 120, y: 150 };
      }),
    };
    const ang = Math.atan2(28 - 48, 280 - 240);
    s2 = reducePool(s2, { type: 'SHOOT', angle: ang, power: 0.65 }, 'p1').state;
    expect(s2.balls.find((b) => b.id === ownBall.id)?.potted).toBe(true);
    expect(s2.turnIndex).toBe(0);
  });
});
