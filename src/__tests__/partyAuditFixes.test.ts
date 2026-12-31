import { describe, expect, it } from 'vitest';
import { createInitialTabooState, reduceTaboo } from '../games/taboo/logic';
import { createInitialAntakshariState, reduceAntakshari } from '../games/antakshari-helper/logic';
import { createInitialWhoAmIState, projectWhoAmI, reduceWhoAmI } from '../games/who-am-i/logic';
import type { RoomPlayer } from '../types/protocol';

const FOUR_PLAYERS: RoomPlayer[] = [
  { playerId: 'p1', nickname: 'A', color: '#22D3EE', emoji: '😀', seat: 0, isHost: true, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p2', nickname: 'B', color: '#F43F5E', emoji: '😎', seat: 1, isHost: false, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p3', nickname: 'C', color: '#A855F7', emoji: '🦊', seat: 2, isHost: false, isConnected: true, lastSeenAt: 0 },
  { playerId: 'p4', nickname: 'D', color: '#FBBF24', emoji: '🐼', seat: 3, isHost: false, isConnected: true, lastSeenAt: 0 },
];

describe('Audit Fixes: Taboo, Antakshari Helper & Who Am I?', () => {
  it('Taboo auto-buzz applies penalty & advances card WITHOUT returning error (so hostEngine keeps state)', () => {
    let s = createInitialTabooState(FOUR_PLAYERS, { packName: 'General', mode: 'silent', timerSec: 60 }, () => 0.2);
    // Give Team A 2 points first so −1 is observable
    s = reduceTaboo(s, { type: 'GOT_IT' }, 'p1').state;
    s = reduceTaboo(s, { type: 'GOT_IT' }, 'p3').state;
    expect(s.scores[0]).toBe(2);

    const forbiddenWord = s.currentCard.forbidden[0];
    const oldWord = s.currentCard.word;
    const res = reduceTaboo(s, { type: 'SEND_CLUE', text: `it is ${forbiddenWord}` }, 'p1');
    expect(res.error).toBeUndefined();
    expect(res.state.scores[0]).toBe(1);
    expect(res.state.currentCard.word).not.toBe(oldWord);
    expect(res.state.history.at(-1)?.outcome).toBe('buzzed');
  });

  it('Taboo blocks opposing team from pressing GOT_IT', () => {
    const s = createInitialTabooState(FOUR_PLAYERS, { packName: 'General', mode: 'silent', timerSec: 60 });
    const res = reduceTaboo(s, { type: 'GOT_IT' }, 'p2'); // p2 is Team B while p1 (Team A) is giver
    expect(res.error).toBeTruthy();
    expect(res.state.scores[0]).toBe(0);
  });

  it('Taboo NEXT_TURN rotates giverIndex and resets turnDeadline', () => {
    const s = createInitialTabooState(FOUR_PLAYERS, { packName: 'General', mode: 'silent', timerSec: 45 });
    const next = reduceTaboo(s, { type: 'NEXT_TURN' }, 'p1').state;
    expect(next.giverIndex).toBe(1);
    expect(next.turnDeadline).toBeGreaterThan(Date.now());
  });

  it('Antakshari SPIN never repeats currentLetter and END_GAME crowns the leading team', () => {
    let s = createInitialAntakshariState(FOUR_PLAYERS, { timerSec: 20 }, () => 0.1);
    const startLetter = s.currentLetter;
    const spun = reduceAntakshari(s, { type: 'SPIN' }, 'p1', () => 0.1).state;
    expect(spun.currentLetter).not.toBe(startLetter);

    // Team A passes, Team B logs 1 song -> Team B leads 1-0!
    s = reduceAntakshari(s, { type: 'PASS' }, 'p1').state;
    s = reduceAntakshari(s, { type: 'LOG_SONG', title: 'Chaiyya Chaiyya' }, 'p2').state;
    const ended = reduceAntakshari(s, { type: 'END_GAME' }, 'p1').state;
    expect(ended.winnerId).toBe('p2'); // Team B player!
  });

  it('Who Am I? hides secret identity from Guesser, validates REPLY index, and scores SOLVED', () => {
    let s = createInitialWhoAmIState(FOUR_PLAYERS, () => 0.3);
    expect(projectWhoAmI(s, 'p1').secretIdentity).toBeNull();
    expect(projectWhoAmI(s, 'p2').secretIdentity).toBe(s.secretIdentity);

    s = reduceWhoAmI(s, { type: 'ASK', text: 'Am I alive?' }, 'p1').state;
    const badReply = reduceWhoAmI(s, { type: 'REPLY', index: 5, reply: 'Yes' }, 'p2');
    expect(badReply.error).toBeTruthy();

    s = reduceWhoAmI(s, { type: 'REPLY', index: 0, reply: 'Yes' }, 'p2').state;
    expect(s.questions[0].reply).toBe('Yes');

    s = reduceWhoAmI(s, { type: 'SOLVED' }, 'p2').state;
    expect(s.winnerId).toBe('p1');
    expect(s.players[0].score).toBe(19);
  });
});

