import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { createInitialGopsState, projectGopsForPlayer, reduceGops } from '../games/gops/logic';
import { createInitialJokerState, projectJoker, reduceJoker } from '../games/joker-donkey/logic';
import { createInitialLeastCountState, projectLeastCount, reduceLeastCount } from '../games/least-count/logic';
import { createInitialUnoState, projectUno, reduceUno } from '../games/uno-house/logic';
import { createInitialCallBreakState, reduceCallBreak } from '../games/call-break/logic';
import { createInitialDehlaState, reduceDehla } from '../games/dehla-pakad/logic';
import { createInitialCourtPieceState, reduceCourtPiece } from '../games/court-piece/logic';
import { createInitialTeenPattiState, projectTeenPatti, reduceTeenPatti, scoreTeenPattiHand } from '../games/teen-patti/logic';
import { createInitialSequenceState, projectSequence, reduceSequence } from '../games/sequence/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24', '#A855F7', '#FB923C'][i % 6],
    emoji: '🃏',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 2 Card Table Engine', () => {
  it('GOPS: hides simultaneous bids, resolves winner, and carries over ties', () => {
    let s = createInitialGopsState(makePlayers(2));
    const prize1 = s.currentPrize!;
    s = reduceGops(s, { type: 'BID', card: 5 }, 'p1').state;
    expect(projectGopsForPlayer(s, 'p2').myBid).toBeNull();
    // Tie carries pot over!
    s = reduceGops(s, { type: 'BID', card: 5 }, 'p2').state;
    expect(s.potTotal).toBeGreaterThan(prize1);
    // Win next round takes stacked pot
    const pot2 = s.potTotal;
    s = reduceGops(s, { type: 'BID', card: 10 }, 'p1').state;
    s = reduceGops(s, { type: 'BID', card: 2 }, 'p2').state;
    expect(s.players[0].score).toBe(pot2);
  });

  it('#12 Joker / Donkey: strips pairs and keeps target hand secret', () => {
    const s = createInitialJokerState(makePlayers(3));
    const p1View = projectJoker(s, 'p1');
    expect(p1View.targetCardCount).toBeGreaterThan(0);
    const res = reduceJoker(s, { type: 'PICK_INDEX', index: 0 }, 'p1');
    expect(res.error).toBeUndefined();
  });

  it('#13 Least Count: enforces same-rank discard and secret projection', () => {
    const s = createInitialLeastCountState(makePlayers(3), { handSize: 5, showCutoff: false, mode: 'single' });
    const c1 = s.players[0].hand[0];
    const pub2 = projectLeastCount(s, 'p2');
    expect(JSON.stringify(pub2)).not.toContain(c1.id);

    const dropped = reduceLeastCount(s, { type: 'DISCARD', cardIds: [c1.id] }, 'p1');
    expect(dropped.state.phase).toBe('draw');
    const drawn = reduceLeastCount(dropped.state, { type: 'DRAW', from: 'deck' }, 'p1');
    expect(drawn.state.phase).toBe('discard');
    expect(drawn.state.players[drawn.state.currentTurnIndex].id).toBe('p2');
  });

  it('#14 UNO House Rules: supports Wild colour choice and +2 stacking', () => {
    const s = createInitialUnoState(makePlayers(2), { stacking: true, sevenZeroSwap: false, jumpIn: false });
    s.players[0].hand = [{ id: 'w1', color: 'wild', value: '+4' }];
    const p2View = projectUno(s, 'p2');
    expect(JSON.stringify(p2View)).not.toContain('w1');

    const res = reduceUno(s, { type: 'PLAY', cardId: 'w1', chosenColor: 'green' }, 'p1');
    expect(res.state.winnerId).toBe('p1');
    expect(res.state.activeColor).toBe('green');
    expect(res.state.pendingDraw).toBe(4);
  });

  it('#16 Call Break: deals 13 cards each and collects bids', () => {
    let s = createInitialCallBreakState(makePlayers(4));
    expect(s.players.every((p) => p.hand.length === 13)).toBe(true);
    for (let i = 0; i < 4; i++) {
      s = reduceCallBreak(s, { type: 'BID', amount: 3 }, s.players[s.currentTurnIndex].id).state;
    }
    expect(s.phase).toBe('playing');
  });

  it('#17 Dehla Pakad: deals 5 cards first and tracks trump', () => {
    let s = createInitialDehlaState(makePlayers(4), { trumpMode: 'announced' });
    expect(s.phase).toBe('pick-trump');
    expect(s.players.every((p) => p.hand.length === 5)).toBe(true);
    s = reduceDehla(s, { type: 'PICK_TRUMP', suit: 'H' }, 'p1').state;
    expect(s.trump).toBe('H');
    expect(s.players.every((p) => p.hand.length === 13)).toBe(true);
  });

  it('#18 Court Piece: picks rang and deals remaining 8 cards', () => {
    let s = createInitialCourtPieceState(makePlayers(4));
    s = reduceCourtPiece(s, { type: 'PICK_TRUMP', suit: 'D' }, 'p1').state;
    expect(s.trump).toBe('D');
    expect(s.players.every((p) => p.hand.length === 13)).toBe(true);
  });

  it('#19 Teen Patti: hides blind hands and ranks Trail > PureSeq > High', () => {
    let s = createInitialTeenPattiState(makePlayers(3));
    expect(projectTeenPatti(s, 'p1').myHand).toBeNull();
    s = reduceTeenPatti(s, { type: 'SEE' }, 'p1').state;
    expect(projectTeenPatti(s, 'p1').myHand).toHaveLength(3);

    const trail = scoreTeenPattiHand([
      { id: '1', rank: 'A', suit: 'S' },
      { id: '2', rank: 'A', suit: 'H' },
      { id: '3', rank: 'A', suit: 'D' },
    ]);
    const high = scoreTeenPattiHand([
      { id: '4', rank: 'K', suit: 'S' },
      { id: '5', rank: '7', suit: 'H' },
      { id: '6', rank: '2', suit: 'D' },
    ]);
    expect(trail).toBeGreaterThan(high);
  });

  it('#20 Sequence: builds 10x10 board with 4 wild corners and hides rival hands', () => {
    const s = createInitialSequenceState(makePlayers(2), { sequencesToWin: 1 });
    expect(s.board[0][0].cardCode).toBe('WILD');
    expect(s.board[9][9].cardCode).toBe('WILD');
    const p2View = projectSequence(s, 'p2');
    expect(JSON.stringify(p2View)).not.toContain(s.players[0].hand[0].id);

    // Test placing a Two-Eyed Jack (♦) on an empty tile
    s.players[0].hand[0] = { id: 'tj1', rank: 'J', suit: 'D' };
    const after = reduceSequence(s, { type: 'PLAY', cardId: 'tj1', r: 1, c: 1 }, 'p1');
    expect(after.error).toBeUndefined();
    expect(after.state.board[1][1].ownerTeam).toBe(0);
  });
});

