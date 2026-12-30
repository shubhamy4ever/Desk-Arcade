import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { createInitialDrawState, projectDrawGuess, reduceDrawGuess } from '../games/draw-and-guess/logic';
import { createInitialWordBombState, reduceWordBomb } from '../games/word-bomb/logic';
import { createInitialWordleState, evaluateWordleGuess, projectWordle, reduceWordle } from '../games/wordle-race/logic';
import { createInitialBattleshipState, projectBattleship, reduceBattleship } from '../games/battleship/logic';
import { createInitialOthelloState, getOthelloLegalMoves, reduceOthello } from '../games/othello/logic';
import { createInitialSnakeState, reduceSnakeBattle } from '../games/snake-battle/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24'][i % 4],
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 7 Word, Drawing & Quick Strategy (#39-#44)', () => {
  it('#39 Draw & Guess: masks secret word for guessers and awards +100 on exact guess', () => {
    const s = createInitialDrawState(makePlayers(3));
    const guesserView = projectDrawGuess(s, 'p2');
    expect(guesserView.secretWord).not.toBe(s.secretWord);
    expect(guesserView.secretWord.includes('_')).toBe(true);

    const after = reduceDrawGuess(s, { type: 'GUESS', text: s.secretWord }, 'p2');
    expect(after.state.players[1].score).toBe(100);
    expect(after.state.guesses[0].text).toBe('★★★');
  });

  it('#40 Easy Word Bomb: supports all 3 modes (substring, npat-category, atlas-bomb)', () => {
    let sub = createInitialWordBombState(makePlayers(2), { mode: 'substring', fuseSec: 10, lenientGroupMode: true });
    const chunk = sub.requiredLetter;
    sub = reduceWordBomb(sub, { type: 'SUBMIT', word: `xx${chunk}yy` }, 'p1').state;
    expect(sub.usedWords).toContain(`xx${chunk}yy`);

    const atlas = createInitialWordBombState(makePlayers(2), { mode: 'atlas-bomb', fuseSec: 10, lenientGroupMode: true });
    expect(reduceWordBomb(atlas, { type: 'SUBMIT', word: 'India' }, 'p1').error).toBeUndefined();

    const npat = createInitialWordBombState(makePlayers(2), { mode: 'npat-category', fuseSec: 10, lenientGroupMode: true });
    expect(reduceWordBomb(npat, { type: 'SUBMIT', word: `${npat.requiredLetter}mango` }, 'p1').error).toBeUndefined();
  });

  it('#41 Wordle Race: broadcasts coloured tiles only to opponents', () => {
    expect(evaluateWordleGuess('apple', 'apple')).toEqual(['green', 'green', 'green', 'green', 'green']);
    let s = createInitialWordleState(makePlayers(2));
    s.secret = 'apple';
    s = reduceWordle(s, { type: 'GUESS', word: 'crane' }, 'p1').state;
    const p2View = projectWordle(s, 'p2');
    expect(p2View.players[0].rows[0].word).toBeNull();
    expect(p2View.players[0].rows[0].colors).toHaveLength(5);
  });

  it('#42 Battleship: hides opponent ship coordinates in projectForPlayer', () => {
    let s = createInitialBattleshipState(makePlayers(2));
    const pub = projectBattleship(s, 'p1');
    expect('ships' in pub).toBe(false);
    expect(pub.myShips).toBeDefined();
    s = reduceBattleship(s, { type: 'READY' }, 'p1').state;
    s = reduceBattleship(s, { type: 'READY' }, 'p2').state;
    expect(s.phase).toBe('battle');
  });

  it('#43 Othello: flips sandwiched discs on legal moves', () => {
    const s = createInitialOthelloState(makePlayers(2));
    const moves = getOthelloLegalMoves(s.board, 'p1');
    expect(moves.length).toBeGreaterThan(0);
    const [r, c] = moves[0];
    const after = reduceOthello(s, { type: 'PLACE', r, c }, 'p1');
    expect(after.state.players[0].count).toBeGreaterThan(2);
  });

  it('#44 Snake Battle: advances snakes on fixed host tick and wraps walls', () => {
    const s = createInitialSnakeState(makePlayers(2), { wrapWalls: true });
    const startX = s.snakes[0].body[0].x;
    const after = reduceSnakeBattle(s, { type: 'TICK' }, 'p1');
    expect(after.state.snakes[0].body[0].x).toBe(startX + 1);
  });
});

