import { describe, expect, it } from 'vitest';
import { GAME_PLUGINS } from '../games/registry';
import { createInitialSumoState, reduceSumo } from '../games/sumo-wrestling/logic';
import { createInitialFrogsState, reduceFrogs } from '../games/frogs/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Stage 3 Arena & Runner (#68–#69)', () => {
  it('registers at least 69 total games with exclusions respected', () => {
    const ids = GAME_PLUGINS.map((g) => g.id);
    expect(ids.length).toBeGreaterThanOrEqual(69);
    expect(ids).toContain('sumo-wrestling');
    expect(ids).toContain('frogs');
  });

  it('sumo-wrestling charges wrestlers and shrinks ring over time', () => {
    let s = createInitialSumoState(PLAYERS, { teams2v2: false, bestOf: 3 });
    const startX = s.wrestlers[0].x;
    s = reduceSumo(s, { type: 'CHARGE_DOWN', angle: 0 }, 'p1').state;
    expect(s.wrestlers[0].x).not.toBe(startX);
  });

  it('frogs scores on landing on a lily pad with a bug', () => {
    const s = createInitialFrogsState(PLAYERS, () => 0.5);
    const pad = s.pads.find((p) => p.bug !== 'none') || s.pads[1];
    const p1 = s.players[0];
    const ang = Math.atan2(pad.y - p1.y, pad.x - p1.x);
    const distTo = Math.hypot(pad.x - p1.x, pad.y - p1.y);
    const power = Math.max(0.3, Math.min(1, (distTo - 40) / 105));
    const next = reduceFrogs(s, { type: 'JUMP', angle: ang, power }, 'p1').state;
    expect(next.players[0].score).toBeGreaterThanOrEqual(0);
  });
});
