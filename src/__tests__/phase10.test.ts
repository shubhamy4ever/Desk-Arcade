import { describe, expect, it } from 'vitest';
import {
  ALL_PHASES,
  buildPhase10Deck,
  createInitialPhase10State,
  findValidPhaseGroups,
  getPhase10BotAction,
  isValidColorFlush,
  isValidRun,
  isValidSet,
  projectPhase10,
  reducePhase10,
  type Phase10Card,
} from '../games/phase-10/logic';
import type { RoomPlayer } from '../types/protocol';

const PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p3', nickname: 'C', color: '#FBBF24', emoji: '🔥', seat: 2, isHost: false, isConnected: true, lastSeenAt: 0 },
];

const num = (id: string, color: 'red' | 'blue' | 'green' | 'yellow', value: number): Phase10Card => ({
  id,
  kind: 'number',
  color,
  value,
});
const wild = (id: string): Phase10Card => ({ id, kind: 'wild' });
const skip = (id: string): Phase10Card => ({ id, kind: 'skip' });

describe('Phase 10', () => {
  it('builds an exact 108-card deck (96 numbers, 8 wilds, 4 skips)', () => {
    const deck = buildPhase10Deck();
    expect(deck.length).toBe(108);
    expect(deck.filter((c) => c.kind === 'number').length).toBe(96);
    expect(deck.filter((c) => c.kind === 'wild').length).toBe(8);
    expect(deck.filter((c) => c.kind === 'skip').length).toBe(4);
  });

  it('validates sets, runs (with wild gap fill), and color flushes accurately', () => {
    expect(isValidSet([num('a', 'red', 5), num('b', 'blue', 5), wild('w')], 3)).toBe(true);
    expect(isValidSet([num('a', 'red', 5), num('b', 'blue', 6), wild('w')], 3)).toBe(false);
    expect(isValidSet([num('a', 'red', 5), num('b', 'blue', 5), skip('s')], 3)).toBe(false);

    expect(isValidRun([num('a', 'red', 3), wild('w'), num('b', 'green', 5), num('c', 'blue', 6)], 4)).toBe(true);
    expect(isValidRun([num('a', 'red', 3), num('b', 'blue', 3), num('c', 'green', 4)], 3)).toBe(false);
    expect(isValidRun([num('a', 'red', 2), num('b', 'green', 7), wild('w')], 3)).toBe(false);

    expect(isValidColorFlush([num('a', 'red', 1), num('b', 'red', 9), wild('w')], 3)).toBe(true);
    expect(isValidColorFlush([num('a', 'red', 1), num('b', 'blue', 9), wild('w')], 3)).toBe(false);
  });

  it('strips opponent hands inside projectPhase10', () => {
    const s = createInitialPhase10State(PLAYERS);
    const v1 = projectPhase10(s, 'p1');
    expect(v1.myHand.length).toBe(10);
    expect(v1.players.every((p) => !('hand' in p))).toBe(true);
    expect(v1.players[1].cardCount).toBe(10);
  });

  it('blocks drawing a Skip from discard and executes Skip turn targeting', () => {
    let s = createInitialPhase10State(PLAYERS);
    s = { ...s, discard: [skip('top_skip')] };
    expect(reducePhase10(s, { type: 'DRAW_DISCARD' }, 'p1').error).toBeTruthy();

    // Give p1 a Skip card in play phase and skip p2 -> turn jumps to p3!
    s = {
      ...s,
      turnPhase: 'play',
      players: s.players.map((p, i) => (i === 0 ? { ...p, hand: [...p.hand, skip('my_skip')] } : p)),
    };
    const res = reducePhase10(s, { type: 'DISCARD', cardId: 'my_skip', skipTargetId: 'p2' }, 'p1');
    expect(res.error).toBeUndefined();
    expect(res.state.currentTurnIndex).toBe(2); // skipped p2!
  });

  it('solves and lays down Phase 1, allows hitting, and completes match on final phase', () => {
    let s = createInitialPhase10State(PLAYERS, { mode: 'quick-5' });
    const p1Hand: Phase10Card[] = [
      num('a1', 'red', 4), num('a2', 'blue', 4), num('a3', 'green', 4),
      num('b1', 'red', 9), num('b2', 'yellow', 9), wild('bw'),
      num('h1', 'yellow', 4),
      num('d1', 'blue', 2),
    ];
    s = {
      ...s,
      turnPhase: 'play',
      players: s.players.map((p, i) => (i === 0 ? { ...p, hand: p1Hand, phaseIndex: 4 } : p)),
    };

    const groups = findValidPhaseGroups(p1Hand, ALL_PHASES[0]);
    expect(groups).not.toBeNull();
    // Test Quick 5 Phase 1 laying cleanly
    let sLay = {
      ...s,
      players: s.players.map((p, i) => (i === 0 ? { ...p, phaseIndex: 0 } : p)),
    };
    const laid = reducePhase10(sLay, { type: 'LAY_PHASE', groups: groups! }, 'p1');
    expect(laid.error).toBeUndefined();
    expect(laid.state.players[0].laidPhase).toBe(true);
    const setGroup = laid.state.players[0].tabledGroups[0];
    const hit = reducePhase10(
      laid.state,
      { type: 'HIT', cardId: 'h1', targetPlayerId: 'p1', groupId: setGroup.id },
      'p1'
    );
    expect(hit.error).toBeUndefined();
    expect(hit.state.players[0].hand.length).toBe(1);

    // Discarding final card ends round and crowns p1 if already on final phase
    const winPrep = {
      ...hit.state,
      players: hit.state.players.map((p, i) => (i === 0 ? { ...p, phaseIndex: 4 } : p)),
    };
    const finished = reducePhase10(winPrep, { type: 'DISCARD', cardId: 'd1' }, 'p1');
    expect(finished.state.winnerId).toBe('p1');
  });

  it('provides legal bot actions across draw and play phases', () => {
    let s = createInitialPhase10State(PLAYERS);
    const drawAct = getPhase10BotAction(s, 'p1', 'smart');
    expect(drawAct).toBeTruthy();
    s = reducePhase10(s, drawAct!, 'p1').state;
    const playAct = getPhase10BotAction(s, 'p1', 'smart');
    expect(playAct).toBeTruthy();
    expect(reducePhase10(s, playAct!, 'p1').error).toBeUndefined();
  });
});

