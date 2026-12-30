import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { createInitialLudoState, reduceLudo } from '../games/ludo/logic';
import { createInitialSnakesState, reduceSnakes } from '../games/snakes-ladders/logic';
import { createInitialBizState, reduceBiz } from '../games/business-india/logic';
import { createInitialChowkaState, reduceChowka } from '../games/chowka-bara/logic';
import { createInitialTambolaState, generateTambolaTicket, reduceTambola } from '../games/tambola/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24'][i % 4],
    emoji: '🎲',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 4 Board & Dice Engine (#25-#29)', () => {
  it('#25 Ludo: Quick Mode unlocks 1 token and forfeits on 3 consecutive sixes', () => {
    let s = createInitialLudoState(makePlayers(2), { quickMode: true });
    expect(s.players[0].tokens[0]).toBe(0);
    s.sixStreak = 2;
    const res = reduceLudo(s, { type: 'ROLL' }, 'p1', () => 0.99); // rolls 6
    expect(res.state.players[res.state.currentTurnIndex].id).toBe('p2');
    expect(res.state.lastBanner).toMatch(/forfeited/i);
  });

  it('#26 Snakes & Ladders: climbs ladders and blocks snakes with Shield', () => {
    let s = createInitialSnakesState(makePlayers(2), { chaosMode: true });
    s.players[0].pos = 2;
    s = reduceSnakes(s, { type: 'ROLL' }, 'p1', () => 0.3).state; // rolls 2 -> square 4 -> ladder to 14
    expect(s.players[0].pos).toBe(14);
    s.currentTurnIndex = 0;
    s.players[0].pos = 15;
    s.players[0].hasShield = true;
    s = reduceSnakes(s, { type: 'ROLL' }, 'p1', () => 0.3).state; // rolls 2 -> snake 17 blocked
    expect(s.players[0].pos).toBe(17);
    expect(s.players[0].hasShield).toBe(false);
  });

  it('#27 Business India Turbo: gives 2 starting properties and supports 80% sell', () => {
    let s = createInitialBizState(makePlayers(2), { mode: 'turbo', rounds: 20 });
    expect(Object.values(s.owners).filter((o) => o === 'p1')).toHaveLength(2);
    const tileIdx = Number(Object.keys(s.owners).find((k) => s.owners[Number(k)] === 'p1'));
    const beforeCash = s.players[0].cash;
    s = reduceBiz(s, { type: 'SELL_PROP', tileIndex: tileIdx }, 'p1').state;
    expect(s.players[0].cash).toBeGreaterThan(beforeCash);
    expect(s.owners[tileIdx]).toBeUndefined();
  });

  it('#28 Ashta Chamma: 0 cowries up rolls 8 (Ashta) with bonus roll', () => {
    let s = createInitialChowkaState(makePlayers(2));
    s = reduceChowka(s, { type: 'ROLL' }, 'p1', () => 0.9).state; // all false -> 8
    expect(s.rollValue).toBe(8);
    expect(s.phase).toBe('move');
    s = reduceChowka(s, { type: 'MOVE', tokenIndex: 0 }, 'p1').state;
    expect(s.players[0].tokens[0]).toBe(8);
    expect(s.players[s.currentTurnIndex].id).toBe('p1'); // bonus roll
  });

  it('#29 Tambola: generates valid 3x9 tickets (5/row) and validates bogeys', () => {
    const ticket = generateTambolaTicket();
    expect(ticket).toHaveLength(3);
    expect(ticket.every((row) => row.filter((v) => v !== null).length === 5)).toBe(true);

    let s = createInitialTambolaState(makePlayers(2), { speedSec: 0 });
    // False early-5 claim triggers bogey
    s = reduceTambola(s, { type: 'CLAIM', claim: 'early-5' }, 'p1').state;
    expect(s.players[0].bogeys).toBe(1);
    expect(s.claims['early-5']).toBeUndefined();
  });
});
