import { describe, expect, it } from 'vitest';
import {
  createInitialSkullState,
  projectSkullForPlayer,
  reduceSkull,
} from '../games/skull-and-roses/logic';
import {
  createInitialJengaState,
  getJengaBotMove,
  reduceJenga,
} from '../games/jenga/logic';
import {
  createInitialTcgState,
  reduceTcg,
} from '../games/taco-cat/logic';
import type { RoomPlayer } from '../types/protocol';

const makePlayers = (count: number): RoomPlayer[] =>
  Array.from({ length: count }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `Player ${i + 1}`,
    color: '#22D3EE',
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Skull & Roses', () => {
  it('hides opponent face-down discs and resolves bid/flip win & skull loss', () => {
    let s = createInitialSkullState(makePlayers(2));
    s = reduceSkull(s, { type: 'PLACE_DISC', kind: 'rose' }, 'p1').state;
    s = reduceSkull(s, { type: 'PLACE_DISC', kind: 'skull' }, 'p2').state;
    expect(s.phase).toBe('place-or-bid');

    // Secret projection check
    const p1View = projectSkullForPlayer(s, 'p1');
    expect(p1View.players[1].revealedDiscs).toHaveLength(0);
    expect(p1View.players[1].stackCount).toBe(1);

    // Bid 1, opponent passes -> p1 flips own rose and scores +1
    s = reduceSkull(s, { type: 'BID', amount: 1 }, 'p1').state;
    s = reduceSkull(s, { type: 'PASS_BID' }, 'p2').state;
    expect(s.phase).toBe('flipping');
    s = reduceSkull(s, { type: 'FLIP_PLAYER', targetPlayerId: 'p1' }, 'p1').state;
    expect(s.phase).toBe('round-over');
    expect(s.players[0].points).toBe(1);
  });

  it('punishes challenger who hits a skull by removing 1 disc', () => {
    let s = createInitialSkullState(makePlayers(2));
    s = reduceSkull(s, { type: 'PLACE_DISC', kind: 'skull' }, 'p1').state;
    s = reduceSkull(s, { type: 'PLACE_DISC', kind: 'rose' }, 'p2').state;
    s = reduceSkull(s, { type: 'BID', amount: 1 }, 'p1').state;
    s = reduceSkull(s, { type: 'PASS_BID' }, 'p2').state;
    const after = reduceSkull(s, { type: 'FLIP_PLAYER', targetPlayerId: 'p1' }, 'p1').state;
    expect(after.phase).toBe('round-over');
    expect(after.players[0].hand.length + after.players[0].stack.length).toBe(3);
  });
});

describe('Jenga Tower', () => {
  it('blocks pulling from top layer and crashes when wobble hits 100%', () => {
    let s = createInitialJengaState(makePlayers(2), { layers: 12 });
    const badTop = reduceJenga(s, { type: 'PULL_BLOCK', layer: 11, slot: 0 }, 'p1');
    expect(badTop.error).toBeDefined();

    const move = getJengaBotMove(s, 'p1')!;
    expect(move).not.toBeNull();
    s = reduceJenga(s, move, 'p1', () => 0.5).state;
    expect(s.wobble).toBeGreaterThan(0);
    expect(s.currentTurnIndex).toBe(1);

    // Force crash by leaving 1 block and pulling it
    const almostEmpty = {
      ...s,
      layers: s.layers.map((l, idx) =>
        idx === 0 ? { ...l, blocks: [true, false, false] as [boolean, boolean, boolean] } : l
      ),
    };
    const crashed = reduceJenga(almostEmpty, { type: 'PULL_BLOCK', layer: 0, slot: 0 }, 'p2').state;
    expect(crashed.wobble).toBe(100);
    expect(crashed.crashedById).toBe('p2');
    expect(crashed.winnerId).toBe('p1');
  });
});

describe('Taco Cat Goat Cheese Pizza', () => {
  it('opens slap window on chant match and gives pile to slowest player', () => {
    const base = createInitialTcgState(makePlayers(2));
    const rigged = {
      ...base,
      chantIndex: 0, // 'taco'
      players: [
        { ...base.players[0], deck: ['taco' as const, 'cat' as const] },
        { ...base.players[1], deck: ['goat' as const, 'pizza' as const] },
      ],
    };
    const flipped = reduceTcg(rigged, { type: 'FLIP' }, 'p1').state;
    expect(flipped.phase).toBe('slap-window');

    const resolved = reduceTcg(flipped, { type: 'SLAP' }, 'p1').state;
    expect(resolved.phase).toBe('play');
    expect(resolved.players[1].deck.length).toBe(3); // p2 picked up center card
    expect(resolved.centerPile).toHaveLength(0);
  });

  it('penalizes false slap immediately', () => {
    const base = createInitialTcgState(makePlayers(2));
    const rigged = {
      ...base,
      centerPile: ['cat' as const, 'goat' as const],
      topCard: 'goat' as const,
      phase: 'play' as const,
    };
    const res = reduceTcg(rigged, { type: 'SLAP' }, 'p2').state;
    expect(res.centerPile).toHaveLength(0);
    expect(res.players[1].deck.length).toBe(base.players[1].deck.length + 2);
  });
});

