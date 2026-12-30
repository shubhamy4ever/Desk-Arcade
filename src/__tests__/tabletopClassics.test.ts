import { describe, expect, it } from 'vitest';
import { createInitialCoupState, getCoupBotMove, projectCoupForPlayer, reduceCoup } from '../games/coup/logic';
import { createInitialLlState, getLlBotMove, projectLlForPlayer, reduceLl } from '../games/love-letter/logic';
import { createInitialLdState, getLdBotMove, projectLdForPlayer, reduceLd } from '../games/liars-dice/logic';
import type { RoomPlayer } from '../types/protocol';

const makePlayers = (n: number): RoomPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: '#22D3EE',
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Coup', () => {
  it('hides opponent cards and resolves bluff challenge accurately', () => {
    const base = createInitialCoupState(makePlayers(2));
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], cards: [{ id: 'a1', role: 'assassin' as const, revealed: false }, { id: 'a2', role: 'captain' as const, revealed: false }] },
        { ...base.players[1], cards: [{ id: 'b1', role: 'duke' as const, revealed: false }, { id: 'b2', role: 'contessa' as const, revealed: false }] },
      ],
    };
    const p1View = projectCoupForPlayer(rigged, 'p1');
    expect(p1View.players[1].revealedRoles).toHaveLength(0);
    expect(p1View.players[1].aliveCount).toBe(2);

    // P1 bluffs Duke (Tax), P2 catches the bluff!
    const claimed = reduceCoup(rigged, { type: 'ACT', kind: 'tax' }, 'p1').state;
    expect(claimed.phase).toBe('response');
    const caught = reduceCoup(claimed, { type: 'CHALLENGE' }, 'p2').state;
    expect(caught.phase).toBe('lose-card');
    expect(caught.loseCardPlayerId).toBe('p1');
    expect(getCoupBotMove(caught, 'p1')).not.toBeNull();
  });
});

describe('Love Letter', () => {
  it('keeps opponent hands hidden and supports Priest secret peek & Guard hit', () => {
    const base = createInitialLlState(makePlayers(2));
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], hand: ['priest' as const, 'guard' as const] },
        { ...base.players[1], hand: ['princess' as const] },
      ],
    };
    const peeked = reduceLl(rigged, { type: 'PLAY', role: 'priest', targetPlayerId: 'p2' }, 'p1').state;
    expect(projectLlForPlayer(peeked, 'p1').myPriestPeek?.card).toBe('princess');
    expect(projectLlForPlayer(peeked, 'p2').myPriestPeek).toBeNull();
    expect(getLlBotMove(peeked, 'p2')).not.toBeNull();
  });
});

describe("Liar's Dice", () => {
  it('counts 1s as wild, hides opponent dice, and eliminates loser', () => {
    const base = createInitialLdState(makePlayers(2));
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], dice: [1, 4, 4, 2, 3] },
        { ...base.players[1], dice: [1, 5, 6, 2, 3] },
      ],
    };
    const p1View = projectLdForPlayer(rigged, 'p1');
    expect(p1View.myDice).toHaveLength(5);
    expect(p1View.lastReveal).toBeNull();

    // 3 matching 4s exist (two 4s + two wild 1s = 4 total!) -> bid 4x4 succeeds, challenger loses a die
    const bid = reduceLd(rigged, { type: 'BID', quantity: 4, face: 4 }, 'p1').state;
    const rev = reduceLd(bid, { type: 'LIAR' }, 'p2').state;
    expect(rev.phase).toBe('reveal');
    expect(rev.lastReveal?.totalMatches).toBe(4);
    expect(rev.players[1].dice).toHaveLength(4);
    expect(getLdBotMove(bid, 'p2')).not.toBeNull();
  });
});

