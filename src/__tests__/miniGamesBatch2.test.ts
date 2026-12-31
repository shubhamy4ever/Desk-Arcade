import { describe, expect, it } from 'vitest';
import { createInitialPigeonState, reducePigeon } from '../games/feed-the-pigeon/logic';
import { createInitialSmileyState, projectSmiley, reduceSmiley } from '../games/smileys-memory/logic';
import { createInitialMemoryState, reduceMemoryCards } from '../games/memory-cards/logic';
import { createInitialFruitsState, projectFruits, reduceFruits } from '../games/fruits-reflex/logic';
import { createInitialNinjaState, reduceNinja } from '../games/ninja-reflex/logic';
import { createInitialSumoState, reduceSumo } from '../games/sumo-wrestling/logic';
import { createInitialFrogsState, reduceFrogs } from '../games/frogs/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Batch 2 Accurate Rewrites (Games 8–14)', () => {
  it('8. Feed the Pigeon spawns crumbs & enforces 450ms reload cooldown', () => {
    let s = createInitialPigeonState(PLAYERS);
    s = reducePigeon(s, { type: 'FIRE' }, 'p1').state;
    expect(s.crumbs.length).toBe(1);
    const second = reducePigeon(s, { type: 'FIRE' }, 'p1').state;
    expect(second.crumbs.length).toBe(1); // blocked by cooldown
  });

  it('9. Smileys tracks pre-shuffle initialCupOrder, uses 7/11/15 swaps & strips owners during shuffle/pick', () => {
    let s = createInitialSmileyState(PLAYERS, { rounds: 3 }, () => 0.4);
    expect(s.swaps.length).toBe(7);
    // Applying swaps sequentially to initialCupOrder must exactly reproduce final cupOrder!
    const sim = [...s.initialCupOrder];
    for (const [a, b] of s.swaps) {
      [sim[a], sim[b]] = [sim[b], sim[a]];
    }
    expect(sim).toEqual(s.cupOrder);
    // During 'show', final cupOrder is stripped; initialCupOrder is visible
    expect(projectSmiley(s).cupOrder.every((x) => x === null)).toBe(true);
    expect(projectSmiley(s).initialCupOrder.filter(Boolean).length).toBe(PLAYERS.length);
    // During 'shuffle' & 'pick', both arrays are stripped
    s = reduceSmiley(s, { type: 'START_SHUFFLE' }, 'p1').state;
    expect(projectSmiley(s).initialCupOrder.every((x) => x === null)).toBe(true);
    expect(projectSmiley(s).cupOrder.every((x) => x === null)).toBe(true);
    s = reduceSmiley(s, { type: 'START_PICK' }, 'p1').state;
    expect(projectSmiley(s).cupOrder.every((x) => x === null)).toBe(true);
  });

  it('10. Memory Cards locks inputs during 950ms mismatch reveal', () => {
    let s = createInitialMemoryState(PLAYERS, { gridSize: '4x4', teams2v2: false }, () => 0.2);
    const firstIcon = s.cards[0].icon;
    const mismatchIdx = s.cards.findIndex((c, i) => i > 0 && c.icon !== firstIcon);
    s = reduceMemoryCards(s, { type: 'FLIP', index: 0 }, 'p1').state;
    s = reduceMemoryCards(s, { type: 'FLIP', index: mismatchIdx }, 'p1').state;
    expect(s.revealed.length).toBe(2);
    const locked = reduceMemoryCards(s, { type: 'FLIP', index: 1 }, 'p1');
    expect(locked.error).toBeTruthy();
    s = reduceMemoryCards(s, { type: 'HIDE_MISMATCH' }, 'p1').state;
    expect(s.turnIndex).toBe(1);
  });

  it('11. Fruits has 12 distinct plates & masks them during pick phase', () => {
    let s = createInitialFruitsState(PLAYERS, () => 0.3);
    expect(s.plates.length).toBe(12);
    expect(new Set(s.plates).size).toBe(12);
    s = reduceFruits(s, { type: 'COVER_PLATES' }, 'p1').state;
    expect(projectFruits(s).plates.every((p) => p === null)).toBe(true);
  });

  it('12. Ninja progresses through all 4 distinct trials', () => {
    let s = createInitialNinjaState(PLAYERS);
    expect(s.trial).toBe('knife');
    s = reduceNinja(s, { type: 'NEXT_TRIAL' }, 'p1').state;
    expect(s.trial).toBe('shuriken');
    s = reduceNinja(s, { type: 'NEXT_TRIAL' }, 'p1').state;
    expect(s.trial).toBe('quickdraw');
    s = reduceNinja(s, { type: 'NEXT_TRIAL' }, 'p1').state;
    expect(s.trial).toBe('bamboo');
  });

  it('13. Sumo bursts on CHARGE_DOWN and stops charging on CHARGE_UP', () => {
    let s = createInitialSumoState(PLAYERS, { teams2v2: false, bestOf: 3 });
    s = reduceSumo(s, { type: 'CHARGE_DOWN', angle: 0 }, 'p1').state;
    expect(s.wrestlers[0].charging).toBe(true);
    s = reduceSumo(s, { type: 'CHARGE_UP' }, 'p1').state;
    expect(s.wrestlers[0].charging).toBe(false);
  });

  it('14. Frogs is turn-based dartboard jump (static R1 -> moving R2+, bullseye +10)', () => {
    let s = createInitialFrogsState(PLAYERS);
    expect(s.round).toBe(1);
    expect(s.targetSpeed).toBe(0); // Round 1 static
    // Bullseye shot straight up from (160,258) to (160,104) => dist = 154
    const exactPower = (154 - 55) / 185;
    s = reduceFrogs(s, { type: 'JUMP', angle: -Math.PI / 2, power: exactPower }, 'p1').state;
    expect(s.players[0].score).toBe(10);
    expect(s.turnIndex).toBe(1);
    // Player 2 jumps -> advances to Round 2 with MOVING target!
    s = reduceFrogs(s, { type: 'JUMP', angle: -Math.PI / 2, power: 0.2 }, 'p2').state;
    expect(s.round).toBe(2);
    expect(s.targetSpeed).toBeGreaterThan(0);
  });
});

