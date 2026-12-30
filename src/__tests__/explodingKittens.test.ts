import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EK_CONFIG,
  createInitialEkState,
  getEkBotMove,
  projectEkForPlayer,
  reduceEk,
} from '../games/exploding-kittens/logic';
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

describe('Exploding Kittens', () => {
  it('deals 1 Defuse + startingCards to each player and inserts N-1 kittens', () => {
    const state = createInitialEkState(makePlayers(3), {
      includeNope: true,
      startingCards: 7,
    });
    expect(state.players).toHaveLength(3);
    for (const p of state.players) {
      expect(p.hand).toHaveLength(8);
      expect(p.hand.some((c) => c.kind === 'defuse')).toBe(true);
    }
    expect(state.drawPile.filter((c) => c.kind === 'explode')).toHaveLength(2);
  });

  it('defuses an Exploding Kitten and re-inserts it at chosen position', () => {
    const base = createInitialEkState(makePlayers(2), {
      includeNope: false,
      startingCards: 5,
    });
    const rigged = {
      ...base,
      drawPile: [
        { id: 'bomb_top', kind: 'explode' as const },
        { id: 'safe_1', kind: 'skip' as const },
        { id: 'safe_2', kind: 'shuffle' as const },
      ],
    };
    const drawRes = reduceEk(rigged, { type: 'DRAW' }, 'p1');
    expect(drawRes.error).toBeUndefined();
    expect(drawRes.state.phase).toBe('insert-kitten');
    expect(drawRes.state.insertPlayerId).toBe('p1');

    const insertRes = reduceEk(
      drawRes.state,
      { type: 'INSERT_KITTEN', position: 0 },
      'p1'
    );
    expect(insertRes.state.phase).toBe('turn');
    expect(insertRes.state.drawPile[0].id).toBe('bomb_top');
    expect(insertRes.state.currentTurnIndex).toBe(1);
  });

  it('eliminates a player without a Defuse and declares survivor winner', () => {
    const base = createInitialEkState(makePlayers(2), {
      includeNope: false,
      startingCards: 5,
    });
    const rigged = {
      ...base,
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, hand: p.hand.filter((c) => c.kind !== 'defuse') } : p
      ),
      drawPile: [{ id: 'bomb_top', kind: 'explode' as const }],
    };
    const res = reduceEk(rigged, { type: 'DRAW' }, 'p1');
    expect(res.state.players[0].isAlive).toBe(false);
    expect(res.state.phase).toBe('finished');
    expect(res.state.winnerId).toBe('p2');
  });

  it('stacks Attack turns properly', () => {
    const base = createInitialEkState(makePlayers(2), {
      includeNope: false,
      startingCards: 5,
    });
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], hand: [{ id: 'atk1', kind: 'attack' as const }] },
        { ...base.players[1], hand: [{ id: 'atk2', kind: 'attack' as const }] },
      ],
    };
    const r1 = reduceEk(rigged, { type: 'PLAY_CARD', cardId: 'atk1' }, 'p1');
    expect(r1.state.currentTurnIndex).toBe(1);
    expect(r1.state.turnsRemaining).toBe(2);

    const r2 = reduceEk(r1.state, { type: 'PLAY_CARD', cardId: 'atk2' }, 'p2');
    expect(r2.state.currentTurnIndex).toBe(0);
    expect(r2.state.turnsRemaining).toBe(4);
  });

  it('strictly hides opponent hands and private See the Future cards', () => {
    const base = createInitialEkState(makePlayers(2), {
      includeNope: false,
      startingCards: 5,
    });
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], hand: [{ id: 'fut1', kind: 'future' as const }] },
        base.players[1],
      ],
    };
    const res = reduceEk(rigged, { type: 'PLAY_CARD', cardId: 'fut1' }, 'p1');
    const p1View = projectEkForPlayer(res.state, 'p1');
    const p2View = projectEkForPlayer(res.state, 'p2');

    expect(p1View.myFutureCards).toHaveLength(3);
    expect(p2View.myFutureCards).toBeNull();
    // Opponent hand should not be exposed anywhere on player view
    expect('hand' in p1View.players[1]).toBe(false);
    expect(p1View.players[1].cardCount).toBe(base.players[1].hand.length);
  });

  it('supports Nope canceling an action and returns valid bot moves', () => {
    const base = createInitialEkState(makePlayers(2), DEFAULT_EK_CONFIG);
    const rigged = {
      ...base,
      players: [
        { ...base.players[0], hand: [{ id: 'sk1', kind: 'skip' as const }] },
        { ...base.players[1], hand: [{ id: 'np1', kind: 'nope' as const }] },
      ],
    };
    const play = reduceEk(rigged, { type: 'PLAY_CARD', cardId: 'sk1' }, 'p1');
    expect(play.state.phase).toBe('nope-window');

    const nope = reduceEk(play.state, { type: 'NOPE' }, 'p2');
    expect(nope.state.phase).toBe('turn');
    expect(nope.state.currentTurnIndex).toBe(0); // Skip was canceled!

    const botMove = getEkBotMove(nope.state, 'p1');
    expect(botMove).not.toBeNull();
  });
});

