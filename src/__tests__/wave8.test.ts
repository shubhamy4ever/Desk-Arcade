import { describe, expect, it } from 'vitest';
import { GAME_PLUGINS } from '../games/registry';
import type { RoomPlayer } from '../types/protocol';
import { createInitialTabooState, projectTaboo, reduceTaboo } from '../games/taboo/logic';
import { createInitialCharadesState, reduceCharades } from '../games/dumb-charades/logic';
import { createInitialJustOneState, projectJustOne, reduceJustOne } from '../games/just-one/logic';
import { createInitialPasswordState, projectPassword, reducePassword } from '../games/password/logic';
import { createInitialWhoAmIState, projectWhoAmI, reduceWhoAmI } from '../games/who-am-i/logic';
import { createInitialTwoTruthsState, projectTwoTruths, reduceTwoTruths } from '../games/two-truths-lie/logic';
import { createInitialAntakshariState, reduceAntakshari } from '../games/antakshari-helper/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24'][i % 4],
    emoji: '🎉',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Master Registry Sanity (All Cuts Respected)', () => {
  it('registers unique games and omits all cut titles', () => {
    const ids = GAME_PLUGINS.map((g) => g.id);
    expect(ids.length).toBeGreaterThanOrEqual(69);
    expect(new Set(ids).size).toBe(ids.length);

    const forbidden = [
      'codenames', 'hangman', 'indian-rummy', 'twenty-nine',
      'teen-do-paanch', 'texas-holdem', 'chess-blitz', 'char-bhar', 'checkers',
    ];
    for (const cut of forbidden) {
      expect(ids).not.toContain(cut);
    }
    for (const g of GAME_PLUGINS) {
      expect(g.rulesSummary.length).toBeGreaterThan(0);
      expect(['silent', 'hangout', 'both']).toContain(g.playStyle);
    }
  });
});

describe('Wave 8 Taboo, Dumb Charades & Party Classics (#45-#51)', () => {
  it('#45 Taboo: hides card from giver teammates and auto-buzzes forbidden words', () => {
    const s = createInitialTabooState(makePlayers(4), { packName: 'General', mode: 'silent', timerSec: 60 });
    expect(projectTaboo(s, 'p1').canSeeCard).toBe(true); // giver
    expect(projectTaboo(s, 'p2').canSeeCard).toBe(true); // opposing team
    expect(projectTaboo(s, 'p3').canSeeCard).toBe(false); // giver's teammate

    const res = reduceTaboo(s, { type: 'SEND_CLUE', text: s.currentCard.forbidden[0] }, 'p1');
    expect(res.error).toBeUndefined();
    expect(res.state.lastBanner).toMatch(/AUTO-BUZZ/i);
    expect(res.state.history.at(-1)?.outcome).toBe('buzzed');
  });

  it('#46 Dumb Charades: rejects letters/digits in Emoji Charades mode', () => {
    const s = createInitialCharadesState(makePlayers(4), { packName: 'Hollywood', mode: 'emoji', emojiCap: 8 });
    expect(reduceCharades(s, { type: 'SEND_EMOJI', emojis: 'hi 123' }, 'p1').error).toMatch(/forbids/i);
    expect(reduceCharades(s, { type: 'SEND_EMOJI', emojis: '🚢🧊💔' }, 'p1').error).toBeUndefined();
  });

  it('#47 Just One: auto-cancels duplicate clues before Guesser sees them', () => {
    let s = createInitialJustOneState(makePlayers(4));
    expect(projectJustOne(s, 'p1').secretWord).toBeNull();
    s = reduceJustOne(s, { type: 'SUBMIT_CLUE', word: 'water' }, 'p2').state;
    s = reduceJustOne(s, { type: 'SUBMIT_CLUE', word: 'WATER' }, 'p3').state;
    s = reduceJustOne(s, { type: 'SUBMIT_CLUE', word: 'bright' }, 'p4').state;
    expect(s.phase).toBe('guess');
    expect(s.survivingClues).toEqual(['bright']);
  });

  it('#48 Password: enforces single-word clues and shrinks points on miss', () => {
    const s = createInitialPasswordState(makePlayers(4));
    expect(projectPassword(s, 'p3').secretWord).toBeNull();
    expect(reducePassword(s, { type: 'CLUE', word: 'two words' }, 'p1').error).toMatch(/1 word/i);
    const clued = reducePassword(s, { type: 'CLUE', word: 'shine' }, 'p1').state;
    const missed = reducePassword(clued, { type: 'GUESS', word: 'nope' }, 'p1').state;
    expect(missed.pointsAvailable).toBe(8);
  });

  it('#49 Who Am I?: hides identity from active Guesser only', () => {
    let s = createInitialWhoAmIState(makePlayers(3));
    expect(projectWhoAmI(s, 'p1').secretIdentity).toBeNull();
    expect(projectWhoAmI(s, 'p2').secretIdentity).toBeTruthy();
    s = reduceWhoAmI(s, { type: 'ASK', text: 'Am I human?' }, 'p1').state;
    s = reduceWhoAmI(s, { type: 'REPLY', index: 0, reply: 'Yes' }, 'p2').state;
    expect(s.questions[0].reply).toBe('Yes');
  });

  it('#50 Two Truths & a Lie: hides lie index until reveal and awards catching/fooling pts', () => {
    let s = createInitialTwoTruthsState(makePlayers(3));
    s = reduceTwoTruths(s, { type: 'SUBMIT', statements: ['A', 'B', 'C'], lieIndex: 1 }, 'p1').state;
    expect(projectTwoTruths(s, 'p2').lieIndex).toBeNull();
    s = reduceTwoTruths(s, { type: 'VOTE', index: 1 }, 'p2').state; // correct (+10)
    s = reduceTwoTruths(s, { type: 'VOTE', index: 0 }, 'p3').state; // fooled (p1 +5)
    expect(s.phase).toBe('reveal');
    expect(s.players[0].score).toBe(5);
    expect(s.players[1].score).toBe(10);
    expect(s.players[2].score).toBe(0);
  });

  it('#51 Antakshari Helper: blocks duplicate songs and tracks scores', () => {
    let s = createInitialAntakshariState(makePlayers(2));
    s = reduceAntakshari(s, { type: 'LOG_SONG', title: 'Chaiyya Chaiyya' }, 'p1').state;
    expect(s.teams[0].score).toBe(1);
    expect(reduceAntakshari(s, { type: 'LOG_SONG', title: 'chaiyya chaiyya' }, 'p2').error).toMatch(/Duplicate/i);
  });
});

