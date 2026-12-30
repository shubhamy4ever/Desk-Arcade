import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { createInitialPenFightState, reducePenFight } from '../games/pen-fight/logic';
import { createInitialCarromState, reduceCarrom } from '../games/carrom/logic';
import { createInitialPocketTanksState, reducePocketTanks } from '../games/pocket-tanks/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E'][i % 2],
    emoji: '🎯',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 5 2D Physics Engine (#30-#32)', () => {
  it('#30 Pen Fight: runs Matter.js flick and updates pen positions', () => {
    const s = createInitialPenFightState(makePlayers(2));
    const after = reducePenFight(s, { type: 'FLICK', dx: 0, dy: -0.9 }, 'p1');
    expect(after.error).toBeUndefined();
    expect(after.state.pens[0].y).toBeLessThan(s.pens[0].y);
    expect(after.state.lastFrames.length).toBeGreaterThan(2);
    expect(after.state.currentTurnIndex).toBe(1);
  });

  it('#31 Carrom: slides striker and shoots coins via Matter.js', () => {
    let s = createInitialCarromState(makePlayers(2));
    s = reduceCarrom(s, { type: 'SLIDE_STRIKER', x: 180 }, 'p1').state;
    const after = reduceCarrom(s, { type: 'SHOOT', dx: 0, dy: -0.95 }, 'p1');
    expect(after.error).toBeUndefined();
    expect(after.state.lastFrames.length).toBeGreaterThan(2);
    expect(after.state.coins.some((c, i) => c.x !== s.coins[i].x || c.y !== s.coins[i].y || c.pocketed)).toBe(true);
  });

  it('#32 Pocket Tanks: simulates ballistic arc and carves hill heightmap', () => {
    const s = createInitialPocketTanksState(makePlayers(2));
    const after = reducePocketTanks(s, { type: 'FIRE', angleDeg: 45, power: 68, weapon: 'nuke' }, 'p1');
    expect(after.error).toBeUndefined();
    expect(after.state.lastArc.length).toBeGreaterThan(2);
    expect(after.state.heights.some((h, i) => h < s.heights[i])).toBe(true);
  });
});

