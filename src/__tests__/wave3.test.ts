import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { parseJsonPackSafely } from '../utils/jsonPack';
import { validateTrumpPack } from '../data/trump-packs/packs';
import {
  createInitialHandCricketState,
  projectHandCricket,
  reduceHandCricket,
} from '../games/hand-cricket/logic';
import { createInitialTrumpState, reduceTrump } from '../games/trump-cards/logic';
import {
  createInitialElementalState,
  projectElemental,
  reduceElemental,
} from '../games/elemental-3v3/logic';
import { createInitialNpatState, projectNpat, reduceNpat } from '../games/npat/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24'][i % 4],
    emoji: '⚡',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 3 Simultaneous Reveal Engine (#21-#24)', () => {
  it('#21 Hand Cricket: hides pending pick, scores runs, and marks OUT on match', () => {
    let s = createInitialHandCricketState(makePlayers(2), { mode: '1-wicket' });
    s = reduceHandCricket(s, { type: 'TOSS_CHOICE', choice: 'bat' }, 'p1').state;

    // p1 locks 4 -> p2 must NOT see it!
    s = reduceHandCricket(s, { type: 'PICK', value: 4 }, 'p1').state;
    const p2View = projectHandCricket(s, 'p2');
    expect(p2View.myLockedPick).toBeNull();
    expect(JSON.stringify(p2View)).not.toContain('"4"');

    // p2 bowls 2 -> +4 runs
    s = reduceHandCricket(s, { type: 'PICK', value: 2 }, 'p2').state;
    expect(s.score).toBe(4);
    expect(s.wickets).toBe(0);

    // Both pick 6 -> OUT! Switches to innings 2 chasing 5
    s = reduceHandCricket(s, { type: 'PICK', value: 6 }, 'p1').state;
    s = reduceHandCricket(s, { type: 'PICK', value: 6 }, 'p2').state;
    expect(s.innings).toBe(2);
    expect(s.target).toBe(5);
  });

  it('#22 Trump Cards: validates custom JSON packs and sweeps winning stat', () => {
    const valid = parseJsonPackSafely(
      JSON.stringify({
        name: 'Custom Test',
        statKeys: ['A', 'B'],
        cards: [
          { name: 'C1', stats: { A: 10, B: 20 } },
          { name: 'C2', stats: { A: 30, B: 10 } },
          { name: 'C3', stats: { A: 20, B: 15 } },
          { name: 'C4', stats: { A: 5, B: 40 } },
        ],
      }),
      validateTrumpPack
    );
    expect(valid.ok).toBe(true);

    const s = createInitialTrumpState(makePlayers(2));
    const before = s.players.reduce((sum, p) => sum + p.deck.length, 0);
    const after = reduceTrump(s, { type: 'CALL_STAT', statKey: s.statKeys[0] }, 'p1');
    expect(after.error).toBeUndefined();
    expect(after.state.players.reduce((sum, p) => sum + p.deck.length, 0)).toBe(before);
  });

  it('#23 3v3 Elemental Battle: resolves simultaneous moves and hides pending choices', () => {
    let s = createInitialElementalState(makePlayers(2), { mode: 'random' });
    const m1 = s.players[0].team[0].def.moves[0].id;
    const m2 = s.players[1].team[0].def.moves[0].id;
    s = reduceElemental(s, { type: 'MOVE', moveId: m1 }, 'p1').state;
    expect(projectElemental(s, 'p2').myLocked).toBe(false);
    expect(projectElemental(s, 'p2').lockedIds).toEqual(['p1']);
    s = reduceElemental(s, { type: 'MOVE', moveId: m2 }, 'p2').state;
    expect(s.turnLog.length).toBeGreaterThan(0);
    const totalHp = s.players.flatMap((p) => p.team).reduce((sum, t) => sum + t.hp, 0);
    const maxHp = s.players.flatMap((p) => p.team).reduce((sum, t) => sum + t.def.maxHp, 0);
    expect(totalHp).toBeLessThan(maxHp);
  });

  it('#24 NPAT: hides opponent answers until review and scores 10 unique / 5 duplicate', () => {
    let s = createInitialNpatState(makePlayers(2), {
      durationSec: 30,
      extraCategories: [],
      rounds: 1,
    });
    const L = s.letter;
    s = reduceNpat(
      s,
      { type: 'SUBMIT', answers: { Name: `${L}alex`, Place: `${L}paris`, Animal: `${L}ant`, Thing: '' } },
      'p1'
    ).state;
    expect(projectNpat(s, 'p2').submissions).toEqual({});

    s = reduceNpat(
      s,
      { type: 'SUBMIT', answers: { Name: `${L}alex`, Place: `${L}pune`, Animal: `${L}ape`, Thing: `${L}pen` } },
      'p2'
    ).state;
    expect(s.phase).toBe('review');

    const done = reduceNpat(s, { type: 'FINISH_REVIEW' }, 'p1').state;
    // p1: Name dup(5) + Place unique(10) + Animal unique(10) + Thing blank(0) = 25
    // p2: Name dup(5) + Place unique(10) + Animal unique(10) + Thing unique(10) = 35
    expect(done.players[0].score).toBe(25);
    expect(done.players[1].score).toBe(35);
    expect(done.winnerId).toBe('p2');
  });
});
