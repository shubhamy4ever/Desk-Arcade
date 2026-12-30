import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHAIN_CONFIG,
  MAX_EXPLOSION_WAVES,
  createInitialChainState,
  getCriticalMass,
  reduceChainReaction,
  type ExplosionWave,
} from '../games/chain-reaction/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  {
    playerId: 'p1',
    nickname: 'Alex',
    color: '#22D3EE',
    emoji: '⚡',
    seat: 0,
    isHost: true,
    isConnected: true,
    lastSeenAt: 0,
  },
  {
    playerId: 'p2',
    nickname: 'Sam',
    color: '#F43F5E',
    emoji: '🦊',
    seat: 1,
    isHost: false,
    isConnected: true,
    lastSeenAt: 0,
  },
];

describe('Chain Reaction logic', () => {
  it('computes critical mass correctly for corner, edge, and interior cells', () => {
    expect(getCriticalMass(9, 6, 0, 0)).toBe(2);
    expect(getCriticalMass(9, 6, 8, 5)).toBe(2);
    expect(getCriticalMass(9, 6, 0, 2)).toBe(3);
    expect(getCriticalMass(9, 6, 4, 0)).toBe(3);
    expect(getCriticalMass(9, 6, 4, 3)).toBe(4);
  });

  it('supports compact (9x6) and classic (12x8) grid presets', () => {
    const compact = createInitialChainState(PLAYERS, DEFAULT_CHAIN_CONFIG);
    expect(compact.rows).toBe(9);
    expect(compact.cols).toBe(6);

    const classic = createInitialChainState(PLAYERS, { preset: 'classic' });
    expect(classic.rows).toBe(12);
    expect(classic.cols).toBe(8);
  });

  it('rejects out-of-turn and opponent-cell placements', () => {
    let state = createInitialChainState(PLAYERS, { preset: 'compact' });

    const outOfTurn = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p2');
    expect(outOfTurn.error).toBe('Not your turn.');

    const p1Move = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p1');
    expect(p1Move.error).toBeUndefined();
    state = p1Move.state;

    const hijack = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p2');
    expect(hijack.error).toMatch(/another player/i);
  });

  it('triggers multi-wave cascades, converts adjacent cells, and eliminates player reduced to 0 orbs', () => {
    let state = createInitialChainState(PLAYERS, { preset: 'compact' });

    // p1 places at corner (0,0) -> 1 orb
    state = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p1').state;
    // p2 places adjacent edge (0,1) -> 1 orb
    state = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 1 }, 'p2').state;

    // Now everyone has played their first turn
    expect(state.players.every((p) => p.hasPlayedFirstTurn)).toBe(true);

    // p1 adds 2nd orb to corner (0,0) -> explodes! Sends 1 to (0,1) (converting p2!) and 1 to (1,0)
    const boom = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p1');
    expect(boom.error).toBeUndefined();

    const waveEvent = boom.events?.find((e) => e.type === 'CHAIN_WAVES');
    expect(waveEvent).toBeDefined();
    const waves = (waveEvent?.payload as { waves: ExplosionWave[] }).waves;
    expect(waves.length).toBeGreaterThanOrEqual(1);

    // Cell (0,1) converted to p1, p2 has 0 orbs -> eliminated, p1 wins immediately!
    expect(boom.state.grid[0][0].count).toBe(0);
    expect(boom.state.grid[0][0].ownerId).toBeNull();
    expect(boom.state.grid[0][1].ownerId).toBe('p1');
    expect(boom.state.grid[0][1].count).toBe(2);
    expect(boom.state.players[1].eliminated).toBe(true);
    expect(boom.state.winnerId).toBe('p1');
  });

  it('handles recursive cascade waves cleanly and terminates safely', () => {
    const state = createInitialChainState(PLAYERS, { preset: 'compact' });
    // Seed a chain along row 0: (0,0)=1 p1, (0,1)=2 p1, (0,2)=2 p2
    state.grid[0][0] = { ownerId: 'p1', count: 1 };
    state.grid[0][1] = { ownerId: 'p1', count: 2 };
    state.grid[0][2] = { ownerId: 'p2', count: 2 };
    state.grid[8][5] = { ownerId: 'p2', count: 1 };
    state.players[0].hasPlayedFirstTurn = true;
    state.players[1].hasPlayedFirstTurn = true;

    const result = reduceChainReaction(state, { type: 'PLACE_ORB', r: 0, c: 0 }, 'p1');
    const waveEvent = result.events?.find((e) => e.type === 'CHAIN_WAVES');
    const waves = (waveEvent?.payload as { waves: ExplosionWave[] }).waves;

    expect(waves.length).toBe(3);
    expect(waves.length).toBeLessThanOrEqual(MAX_EXPLOSION_WAVES);
    // (0,2) exploded in wave 3, emptying itself and spreading p1 orbs to (0,1), (0,3), and (1,2)
    expect(result.state.grid[0][2].ownerId).toBeNull();
    expect(result.state.grid[0][2].count).toBe(0);
    expect(result.state.grid[0][1].ownerId).toBe('p1');
    expect(result.state.grid[0][3].ownerId).toBe('p1');
    expect(result.state.grid[1][2].ownerId).toBe('p1');
    // p2 still holds bottom-right corner so no winner yet
    expect(result.state.winnerId).toBeNull();
  });
});
