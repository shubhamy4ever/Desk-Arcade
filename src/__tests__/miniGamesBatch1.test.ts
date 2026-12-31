import { describe, expect, it } from 'vitest';
import { createInitialSushiState, reduceSushiStack } from '../games/sushi-stack/logic';
import { createInitialSilentTimerState, projectSilentTimer, reduceSilentTimer } from '../games/silent-timer/logic';
import { createInitialCrocState, projectCroc, reduceCroc } from '../games/crocodile-chomp/logic';
import { createInitialTrafficState, reduceTraffic } from '../games/traffic-light/logic';
import { createInitialSquaresState, makeCalibratedLayout, polygonArea, projectSquaresArea, reduceSquaresArea } from '../games/squares-area/logic';
import { createInitialOrbitState, reduceOrbit } from '../games/orbit-rings/logic';
import { createInitialGrabFishState, reduceGrabFish, type GrabFishState } from '../games/grab-the-fish/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p3', nickname: 'C', color: '#A855F7', emoji: '🦊', seat: 2, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Batch 1 Accurate Rewrites (Games 1–7)', () => {
  it('1. Sushi: perfect drop snaps centered & increments streak; miss costs life', () => {
    let s = createInitialSushiState(PLAYERS, { mode: 'race-15' });
    s = reduceSushiStack(s, { type: 'DROP', craneX: 0 }, 'p1').state;
    expect(s.lanes[0].perfectStreak).toBe(1);
    expect(s.lanes[0].stack.length).toBe(2);
    s = reduceSushiStack(s, { type: 'TICK_SIM', dtMs: 70 }, 'p1').state;
    s = reduceSushiStack(s, { type: 'TICK_SIM', dtMs: 70 }, 'p1').state;
    s = reduceSushiStack(s, { type: 'TICK_SIM', dtMs: 70 }, 'p1').state;
    s = reduceSushiStack(s, { type: 'DROP', craneX: 1.0 }, 'p1').state;
    expect(s.lanes[0].lives).toBe(2);
  });

  it('2. Timer: hides stops during counting, scores 3/2/1, and guards timeout', () => {
    let s = createInitialSilentTimerState(PLAYERS, { rounds: 3 }, () => 0.5);
    expect(s.targetMs).toBeGreaterThanOrEqual(4000);
    expect(s.targetMs).toBeLessThanOrEqual(11000);
    s = reduceSilentTimer(s, { type: 'STOP', elapsedMs: s.targetMs + 50 }, 'p1').state;
    expect(projectSilentTimer(s, 'p2').stops).toEqual({});
    s = reduceSilentTimer(s, { type: 'TIMEOUT_LOCK' }, 'p1').state;
    expect(s.phase).toBe('reveal');
    expect(s.players[0].score).toBe(3);
  });

  it('3. Crocodile: strips trapIndex from projection and eliminates on trap hit', () => {
    const s = createInitialCrocState(PLAYERS, undefined, () => 0.0); // startIdx=0, trapIndex=0
    expect('trapIndex' in (projectCroc(s) as Record<string, unknown>)).toBe(false);
    const next = reduceCroc(s, { type: 'PRESS_TOOTH', index: 0 }, 'p1', () => 0.5).state;
    expect(next.lastSnapped).toBe(true);
    expect(next.players[0].eliminated).toBe(true);
  });

  it('4. Traffic Light: flags false start if released before LIGHTS OUT', () => {
    let s = createInitialTrafficState(PLAYERS);
    s = reduceTraffic(s, { type: 'START_COUNTDOWN' }, 'p1').state;
    s = reduceTraffic(s, { type: 'RELEASE' }, 'p1').state;
    expect(s.players[0].failed).toBe(true);
    s = reduceTraffic(s, { type: 'LIGHTS_OUT' }, 'p1').state;
    s = reduceTraffic(s, { type: 'RELEASE', reactionMs: 210 }, 'p2').state;
    s = reduceTraffic(s, { type: 'RELEASE', reactionMs: 290 }, 'p3').state;
    expect(s.phase).toBe('reveal');
    expect(s.players[1].score).toBe(3);
  });

  it('5. Squares: Shoelace calibrated polygons strictly sum to ~100% with tight 1.2%–3.8% margin', () => {
    for (let i = 0; i < 10; i++) {
      const layout = makeCalibratedLayout(() => ((i * 37 + 13) % 100) / 100);
      const total = layout.polygons.reduce((acc, p) => acc + polygonArea(p), 0);
      expect(total).toBeCloseTo(160000, 0);
      const sorted = [...layout.areas].sort((a, b) => b - a);
      expect(sorted[0] - sorted[1]).toBeGreaterThanOrEqual(1.1);
      expect(sorted[0] - sorted[1]).toBeLessThanOrEqual(4.0);
    }
    let s = createInitialSquaresState(PLAYERS, { rounds: 5 }, () => 0.4);
    expect(projectSquaresArea(s, 'p1').layout.areas).toBeNull();
    s = reduceSquaresArea(s, { type: 'PICK', index: s.layout.largestIndex }, 'p1').state;
    expect(projectSquaresArea(s, 'p2').picks).toEqual({});
  });

  it('6. Rings: hit reverses spin, bumps streak, and narrows arc', () => {
    const s = createInitialOrbitState(PLAYERS);
    const p = s.players[0];
    const next = reduceOrbit(s, { type: 'STRIKE', orbAngle: p.targetAngle }, 'p1').state;
    const np = next.players[0];
    expect(np.streak).toBe(2);
    expect(np.angularSpeed).toBeLessThan(0);
    expect(np.arcSpan).toBeLessThan(p.arcSpan);
  });

  it('7. Grab the Fish: one fish at a time (normal +1, bomb -2)', () => {
    let s = createInitialGrabFishState(PLAYERS, { goalFish: 3 }, () => 0.2);
    expect(s.phase).toBe('waiting');
    expect(s.currentFish).toBeNull();

    // Normal fish: first player to snatch gets +1 and enters pause
    s = { ...s, phase: 'active', currentFish: 'normal', fishTimerMs: 3000 };
    s = reduceGrabFish(s, { type: 'SHOOT_PAW' }, 'p1').state;
    expect(s.players[0].score).toBe(1);
    expect(s.phase).toBe('pause');

    // Bomb fish: burns grabber for -2 (clamped >= 0) & stuns
    let sb: GrabFishState = {
      ...createInitialGrabFishState(PLAYERS, { goalFish: 5 }, () => 0.9),
      phase: 'active',
      currentFish: 'bomb',
      fishTimerMs: 2000,
    };
    sb = {
      ...sb,
      players: sb.players.map((p, i) => (i === 1 ? { ...p, score: 3 } : p)),
    };
    sb = reduceGrabFish(sb, { type: 'SHOOT_PAW' }, 'p2').state;
    expect(sb.players[1].score).toBe(1); // 3 - 2 = 1
    expect(sb.players[1].stunnedUntilMs).toBeGreaterThan(0);
    expect(sb.phase).toBe('pause');
  });
});

