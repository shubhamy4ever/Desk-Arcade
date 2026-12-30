import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BLUFF_CONFIG,
  createInitialBluffState,
  projectBluffForPlayer,
  reduceBluff,
  type BluffState,
} from '../games/bluff/logic';
import type { RoomPlayer } from '../types/protocol';

function makePlayers(count: number): RoomPlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `Player ${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24', '#A855F7', '#FB923C'][i],
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Bluff / Cheat logic', () => {
  it('deals 1 deck (52 cards) for 2-4 players and 2 decks (104 cards) for 5-6 players evenly', () => {
    const s4 = createInitialBluffState(makePlayers(4), DEFAULT_BLUFF_CONFIG);
    expect(s4.deckCount).toBe(1);
    expect(s4.players.reduce((sum, p) => sum + p.hand.length, 0)).toBe(52);
    expect(s4.players.every((p) => p.hand.length === 13)).toBe(true);

    const s6 = createInitialBluffState(makePlayers(6), DEFAULT_BLUFF_CONFIG);
    expect(s6.deckCount).toBe(2);
    expect(s6.players.reduce((sum, p) => sum + p.hand.length, 0)).toBe(104);
    const sizes = s6.players.map((p) => p.hand.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it('never leaks opponent hands or face-down center pile cards in projectForPlayer', () => {
    let state = createInitialBluffState(makePlayers(3), DEFAULT_BLUFF_CONFIG);
    const p1Card = state.players[0].hand[0];
    const p2Cards = state.players[1].hand;

    // p1 drops 1 card face-down claiming rank K
    state = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: [p1Card.id], declaredRank: 'K' },
      'p1'
    ).state;

    const p2View = projectBluffForPlayer(state, 'p2');
    const serialized = JSON.stringify(p2View);

    // Must NOT leak p1's dropped card ID
    expect(serialized).not.toContain(p1Card.id);
    // Must only contain p2's own cards
    expect(p2View.myHand.map((c) => c.id)).toEqual(p2Cards.map((c) => c.id));
    expect(p2View.centerPileCount).toBe(1);
    expect(p2View.lastDropSummary).toEqual({
      playerId: 'p1',
      declaredRank: 'K',
      count: 1,
    });
    // No revealInfo while still playing
    expect(p2View.revealInfo).toBeNull();
  });

  it('resolves CAUGHT BLUFFING: pile goes to bluffer and challenger starts next round', () => {
    const state: BluffState = {
      phase: 'playing',
      deckCount: 1,
      autoAdvanceReveal: true,
      players: [
        {
          id: 'p1',
          nickname: 'A',
          color: '#22D3EE',
          emoji: '⚡',
          hand: [
            { id: 'c1', rank: '3', suit: 'S' },
            { id: 'c2', rank: '9', suit: 'H' },
          ],
        },
        {
          id: 'p2',
          nickname: 'B',
          color: '#F43F5E',
          emoji: '🦊',
          hand: [{ id: 'c3', rank: 'A', suit: 'D' }],
        },
      ],
      currentTurnIndex: 0,
      activeDeclaredRank: null,
      centerPile: [],
      burnedCount: 0,
      lastDrop: null,
      passedPlayerIds: [],
      revealInfo: null,
      winnerId: null,
      roundNumber: 1,
      actionSeq: 0,
    };

    // p1 lies: drops 3S claiming 'A'
    const afterDrop = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: ['c1'], declaredRank: 'A' },
      'p1'
    ).state;

    // p2 calls bluff!
    const afterCall = reduceBluff(afterDrop, { type: 'CALL_BLUFF' }, 'p2');
    expect(afterCall.state.phase).toBe('reveal');
    expect(afterCall.state.revealInfo?.wasBluff).toBe(true);
    expect(afterCall.state.revealInfo?.loserId).toBe('p1');
    expect(afterCall.state.revealInfo?.nextStarterId).toBe('p2');
    expect(afterCall.state.players[0].hand).toHaveLength(2); // picked c1 back up

    const nextRound = reduceBluff(afterCall.state, { type: 'ADVANCE_AFTER_REVEAL' }, 'p1').state;
    expect(nextRound.phase).toBe('playing');
    expect(nextRound.players[nextRound.currentTurnIndex].id).toBe('p2');
    expect(nextRound.activeDeclaredRank).toBeNull();
  });

  it('resolves HONEST PLAY: pile goes to challenger and honest empty-hand player wins after reveal', () => {
    const state: BluffState = {
      phase: 'playing',
      deckCount: 1,
      autoAdvanceReveal: true,
      players: [
        {
          id: 'p1',
          nickname: 'A',
          color: '#22D3EE',
          emoji: '⚡',
          hand: [{ id: 'c1', rank: 'A', suit: 'S' }],
        },
        {
          id: 'p2',
          nickname: 'B',
          color: '#F43F5E',
          emoji: '🦊',
          hand: [{ id: 'c2', rank: 'K', suit: 'H' }],
        },
      ],
      currentTurnIndex: 0,
      activeDeclaredRank: null,
      centerPile: [],
      burnedCount: 0,
      lastDrop: null,
      passedPlayerIds: [],
      revealInfo: null,
      winnerId: null,
      roundNumber: 1,
      actionSeq: 0,
    };

    // p1 plays final card honestly
    const afterDrop = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: ['c1'], declaredRank: 'A' },
      'p1'
    ).state;

    // p2 wrongly calls bluff
    const afterCall = reduceBluff(afterDrop, { type: 'CALL_BLUFF' }, 'p2').state;
    expect(afterCall.phase).toBe('reveal');
    expect(afterCall.revealInfo?.wasBluff).toBe(false);
    expect(afterCall.revealInfo?.loserId).toBe('p2');
    expect(afterCall.revealInfo?.pendingWinnerId).toBe('p1');
    expect(afterCall.players[1].hand).toHaveLength(2);

    const finished = reduceBluff(afterCall, { type: 'ADVANCE_AFTER_REVEAL' }, 'p1').state;
    expect(finished.phase).toBe('finished');
    expect(finished.winnerId).toBe('p1');
  });

  it('auto-burns the center pile when all other players pass in a circle', () => {
    let state = createInitialBluffState(makePlayers(3), DEFAULT_BLUFF_CONFIG);
    const card1 = state.players[0].hand[0];

    state = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: [card1.id], declaredRank: '7' },
      'p1'
    ).state;

    state = reduceBluff(state, { type: 'PASS' }, 'p2').state;
    expect(state.centerPile).toHaveLength(1);

    const burnRes = reduceBluff(state, { type: 'PASS' }, 'p3');
    expect(burnRes.state.centerPile).toHaveLength(0);
    expect(burnRes.state.burnedCount).toBe(1);
    expect(burnRes.state.activeDeclaredRank).toBeNull();
    expect(burnRes.state.players[burnRes.state.currentTurnIndex].id).toBe('p1');
    expect(burnRes.events?.some((e) => e.type === 'BLUFF_BURN')).toBe(true);
  });

  it('gives opponent full turn actions (Add, Pass, Call Bluff) after a drop and tracks willBurnOnPass', () => {
    let state = createInitialBluffState(makePlayers(2), DEFAULT_BLUFF_CONFIG);
    const p1Card = state.players[0].hand[0];

    state = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: [p1Card.id], declaredRank: 'Q' },
      'p1'
    ).state;

    const p2View = projectBluffForPlayer(state, 'p2');
    expect(p2View.currentTurnPlayerId).toBe('p2');
    expect(p2View.canCallBluff).toBe(true);
    expect(p2View.awaitingChallengeOnly).toBe(false);
    expect(p2View.willBurnOnPass).toBe(true);

    // p2 can play their own turn by adding a card claiming the same declared rank 'Q'
    const p2Card = p2View.myHand[0];
    const afterP2Drop = reduceBluff(
      state,
      { type: 'DROP_CARDS', cardIds: [p2Card.id] },
      'p2'
    );
    expect(afterP2Drop.error).toBeUndefined();
    expect(afterP2Drop.state.activeDeclaredRank).toBe('Q');
    expect(afterP2Drop.state.centerPile).toHaveLength(2);
    expect(afterP2Drop.state.players[afterP2Drop.state.currentTurnIndex].id).toBe('p1');
  });
});

