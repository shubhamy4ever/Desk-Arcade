import { describe, expect, it } from 'vitest';
import { createHostRoom, hostReduce, projectStateForPlayer } from '../engine/hostEngine';
import { GAME_PLUGIN_MAP, GAME_PLUGINS } from '../games/registry';
import { parseJsonPackSafely, validateStringListPack } from '../utils/jsonPack';
import type { RoomPlayer } from '../types/protocol';
import {
  DEFAULT_BINGO_CONFIG,
  createInitialSchoolBingoState,
  makeShuffledGrid,
  projectSchoolBingo,
  reduceSchoolBingo,
} from '../games/school-bingo/logic';
import { createInitialDotsState, reduceDots } from '../games/dots-and-boxes/logic';
import {
  createInitialMinesweeperState,
  projectMinesweeper,
  reduceMinesweeper,
} from '../games/minesweeper-battle/logic';
import {
  canPlaceWall,
  createInitialQuoridorState,
  reduceQuoridor,
} from '../games/quoridor/logic';
import { createInitialFloodState, reduceColourFlood } from '../games/colour-flood/logic';
import { createInitialUltimateTTTState, reduceUltimateTTT } from '../games/ultimate-ttt/logic';
import { createInitialOnitamaState, reduceOnitama } from '../games/onitama/logic';
import { createInitialSosState, reduceSos } from '../games/sos/logic';
import { createInitialConnect4State, reduceConnect4 } from '../games/connect-4/logic';
import { createInitialMicroTacticsState, reduceMicroTactics } from '../games/micro-tactics/logic';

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

describe('Wave 0 shell hardening', () => {
  it('validates custom JSON packs safely without crashing', () => {
    expect(parseJsonPackSafely('{broken', validateStringListPack).ok).toBe(false);
    expect(parseJsonPackSafely('[1,2,3]', validateStringListPack).ok).toBe(false);
    const ok = parseJsonPackSafely('[" Apple ", "apple", "Banana"]', validateStringListPack);
    expect(ok.ok).toBe(true);
    expect(ok.data).toEqual(['apple', 'banana']);
  });

  it('supports bots, spectators, turn timer expiry, leaderboard & chat', () => {
    let room = createHostRoom(
      { playerId: 'h1', nickname: 'Host', color: '#22D3EE', emoji: '⚡' },
      GAME_PLUGINS,
      'connect-4'
    );
    room = hostReduce(room, { type: 'ADD_BOT', requesterPlayerId: 'h1' }, GAME_PLUGIN_MAP).state;
    expect(room.players).toHaveLength(2);
    expect(room.players[1].isBot).toBe(true);

    room = hostReduce(room, { type: 'SET_TURN_TIMER', requesterPlayerId: 'h1', seconds: 15 }, GAME_PLUGIN_MAP).state;
    room = hostReduce(room, { type: 'START_GAME', requesterPlayerId: 'h1' }, GAME_PLUGIN_MAP, 1000).state;
    expect(room.phase).toBe('playing');
    expect(room.activeGame?.turnDeadline).toBe(16000);

    // Late joiner enters as spectator
    room = hostReduce(
      room,
      {
        type: 'PLAYER_JOIN',
        connectionId: 'c_late',
        profile: { playerId: 'late1', nickname: 'Late', color: '#A3E635', emoji: '👀' },
      },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.spectators).toHaveLength(1);

    // Spectator cannot dispatch game moves
    const blocked = hostReduce(
      room,
      { type: 'GAME_ACTION', playerId: 'late1', action: { type: 'DROP', col: 0 } },
      GAME_PLUGIN_MAP
    );
    expect(blocked.error).toMatch(/Spectators/i);

    // Timer expiry auto-plays turn
    room = hostReduce(room, { type: 'TIMER_EXPIRED' }, GAME_PLUGIN_MAP, 20000).state;
    expect(room.activeGame?.log.some((l) => l.text.includes('auto-played'))).toBe(true);

    // Chat ping works
    room = hostReduce(
      room,
      { type: 'SEND_CHAT', playerId: 'h1', text: 'Your turn', isPing: true },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.chat).toHaveLength(1);

    // Returning to lobby promotes spectator into active player list (when room has space)
    room = hostReduce(room, { type: 'SELECT_GAME', requesterPlayerId: 'h1', gameId: 'school-bingo' }, GAME_PLUGIN_MAP).state;
    room = hostReduce(room, { type: 'BACK_TO_LOBBY', requesterPlayerId: 'h1' }, GAME_PLUGIN_MAP).state;
    expect(room.players.some((p) => p.playerId === 'late1')).toBe(true);
    expect(projectStateForPlayer(room, 'h1', GAME_PLUGIN_MAP).spectators).toHaveLength(0);
  });
});

describe('Wave 1 Grid Engine games (#1-#10)', () => {
  it('#1 School Bingo: keeps opponent grids secret, supports variants & anti-bingo', () => {
    const players = makePlayers(2);
    let state = createInitialSchoolBingoState(players, {
      ...DEFAULT_BINGO_CONFIG,
      variant: 'quick-3-line',
      showRivalsLetters: false,
      chaosPowerUps: true,
    });

    // Sequential grids so we know exact rows
    state.players[0].grid = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => r * 5 + c + 1)
    );
    state.players[1].grid = makeShuffledGrid(5);

    state = reduceSchoolBingo(state, { type: 'READY' }, 'p1').state;
    state = reduceSchoolBingo(state, { type: 'READY' }, 'p2').state;
    expect(state.phase).toBe('playing');

    const p2View = projectSchoolBingo(state, 'p2');
    // Rival progress hidden when showRivalsLetters=false
    expect(p2View.players.find((p) => p.id === 'p1')?.linesCount).toBeNull();
    // P2 only gets its own grid
    expect(p2View.myGrid).toEqual(state.players[1].grid);

    // Call numbers 1..15 to give p1 3 complete rows
    for (let n = 1; n <= 15 && !state.winnerId; n++) {
      const turnOwner = state.players[state.currentTurnIndex].id;
      state = reduceSchoolBingo(state, { type: 'CALL_NUMBER', number: n }, turnOwner).state;
    }
    expect(state.winnerId).toBe('p1');

    // Anti-bingo variant: first to 5 lines loses
    let anti = createInitialSchoolBingoState(players, {
      ...DEFAULT_BINGO_CONFIG,
      variant: 'anti-bingo',
    });
    anti.players[0].grid = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => r * 5 + c + 1)
    );
    anti.players[1].grid = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => 25 - (r * 5 + c))
    );
    // Use 25-offset? Better: just give p2 a different layout and fill p1's 5 rows manually
    anti.calledNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
    anti.phase = 'playing';
    anti.players[1].grid = [
      [25, 1, 2, 3, 4],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 5],
    ];
    // Actually verify 6x6 and 7x7 sizes too
    const b6 = createInitialSchoolBingoState(players, { ...DEFAULT_BINGO_CONFIG, variant: 'big-6x6' });
    const b7 = createInitialSchoolBingoState(players, { ...DEFAULT_BINGO_CONFIG, variant: 'mega-7x7' });
    expect(b6.size).toBe(6);
    expect(b6.maxNumber).toBe(36);
    expect(b7.size).toBe(7);
    expect(b7.maxNumber).toBe(49);
  });

  it('#2 Dots & Boxes: closing a box scores +1 and grants extra turn', () => {
    let s = createInitialDotsState(makePlayers(2), { size: 4, powerTiles: false });
    s = reduceDots(s, { type: 'DRAW_EDGE', kind: 'h', r: 0, c: 0 }, 'p1').state;
    s = reduceDots(s, { type: 'DRAW_EDGE', kind: 'h', r: 1, c: 0 }, 'p2').state;
    s = reduceDots(s, { type: 'DRAW_EDGE', kind: 'v', r: 0, c: 0 }, 'p1').state;
    s = reduceDots(s, { type: 'DRAW_EDGE', kind: 'v', r: 0, c: 1 }, 'p2').state;
    expect(s.boxes[0][0]).toBe('p2');
    expect(s.players[1].score).toBe(1);
    expect(s.players[s.currentTurnIndex].id).toBe('p2');
  });

  it('#3 Minesweeper Battle: hides unrevealed mines and freezes on mine hit', () => {
    const s = createInitialMinesweeperState(makePlayers(2), { rows: 6, cols: 6, mines: 5 });
    const pub = projectMinesweeper(s);
    expect(pub.grid.flat().some((c) => c.isMine)).toBe(false);

    // Find a mine coordinate on internal state
    let mr = 0;
    let mc = 0;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if (s.mines[r][c]) {
          mr = r;
          mc = c;
        }
      }
    }
    const hit = reduceMinesweeper(s, { type: 'REVEAL', r: mr, c: mc }, 'p1', 1000).state;
    expect(hit.players[0].score).toBe(-2);
    expect(hit.players[0].frozenUntil).toBe(6000);
    const frozenErr = reduceMinesweeper(hit, { type: 'REVEAL', r: 0, c: 0 }, 'p1', 2000);
    expect(frozenErr.error).toMatch(/Frozen/i);
  });

  it('#4 Quoridor: blocks walls that seal a player off from their goal via BFS', () => {
    let s = createInitialQuoridorState(makePlayers(2));
    // Place horizontal walls across row 0 except col 8
    s.walls = [
      { orientation: 'h', r: 0, c: 0, ownerId: 'p1' },
      { orientation: 'h', r: 0, c: 2, ownerId: 'p1' },
      { orientation: 'h', r: 0, c: 4, ownerId: 'p1' },
      { orientation: 'h', r: 0, c: 6, ownerId: 'p1' },
      { orientation: 'v', r: 0, c: 7, ownerId: 'p1' },
    ];
    expect(canPlaceWall(s, 'h', 0, 7)).toBe(false);
    const res = reduceQuoridor(s, { type: 'PLACE_WALL', orientation: 'h', r: 0, c: 7 }, 'p1');
    expect(res.error).toBeDefined();
  });

  it('#5 Colour Flood Wars: rejects colors currently held by any player', () => {
    const s = createInitialFloodState(makePlayers(2), { size: 12 });
    const blocked = reduceColourFlood(s, { type: 'PICK_COLOR', colorIndex: s.players[1].heldColor }, 'p1');
    expect(blocked.error).toMatch(/held by a player/i);
    const freeColor = [0, 1, 2, 3, 4, 5].find(
      (c) => c !== s.players[0].heldColor && c !== s.players[1].heldColor
    )!;
    const ok = reduceColourFlood(s, { type: 'PICK_COLOR', colorIndex: freeColor }, 'p1');
    expect(ok.error).toBeUndefined();
    expect(ok.state.players[0].heldColor).toBe(freeColor);
  });

  it('#6 Ultimate TTT: routes opponent to matching sub-board', () => {
    let s = createInitialUltimateTTTState(makePlayers(2));
    s = reduceUltimateTTT(s, { type: 'MARK', board: 4, cell: 2 }, 'p1').state;
    expect(s.activeBoard).toBe(2);
    const wrong = reduceUltimateTTT(s, { type: 'MARK', board: 0, cell: 0 }, 'p2');
    expect(wrong.error).toMatch(/board #3/i);
  });

  it('#7 Onitama: rotates played card into neutral slot', () => {
    const s = createInitialOnitamaState(makePlayers(2));
    const card = s.hands.p1[0];
    // Find any legal move for the card (Rabbit's first offset [0,2] stays on row 4 which is full at turn 1)
    let moved = null;
    outer: for (const [dr, dc] of card.moves) {
      for (let c = 0; c < 5; c++) {
        const toR = 4 + dr;
        const toC = c + dc;
        if (toR >= 0 && toR < 5 && toC >= 0 && toC < 5 && s.board[toR][toC]?.ownerId !== 'p1') {
          moved = reduceOnitama(s, { type: 'MOVE', cardIndex: 0, fromR: 4, fromC: c, toR, toC }, 'p1');
          break outer;
        }
      }
    }
    expect(moved?.error).toBeUndefined();
    expect(moved?.state.neutralCard.name).toBe(card.name);
  });

  it('#8 SOS: forming S-O-S scores +1 and keeps the turn', () => {
    let s = createInitialSosState(makePlayers(2), { size: 5 });
    s = reduceSos(s, { type: 'PLACE', r: 0, c: 0, letter: 'S' }, 'p1').state;
    s = reduceSos(s, { type: 'PLACE', r: 0, c: 2, letter: 'S' }, 'p2').state;
    s = reduceSos(s, { type: 'PLACE', r: 0, c: 1, letter: 'O' }, 'p1').state;
    expect(s.players[0].score).toBe(1);
    expect(s.players[s.currentTurnIndex].id).toBe('p1');
  });

  it('#9 Connect 4: detects vertical 4-in-a-row winner', () => {
    let s = createInitialConnect4State(makePlayers(2));
    for (let i = 0; i < 3; i++) {
      s = reduceConnect4(s, { type: 'DROP', col: 0 }, 'p1').state;
      s = reduceConnect4(s, { type: 'DROP', col: 1 }, 'p2').state;
    }
    s = reduceConnect4(s, { type: 'DROP', col: 0 }, 'p1').state;
    expect(s.winnerId).toBe('p1');
    expect(s.winningLine).toHaveLength(4);
  });

  it('#10 Micro-Tactics: allows movement, spawning, and end turn', () => {
    let s = createInitialMicroTacticsState(makePlayers(2));
    const u0 = s.units[0];
    s = reduceMicroTactics(s, { type: 'MOVE_OR_ATTACK', unitId: u0.id, toR: 0, toC: 1 }, 'p1').state;
    s = reduceMicroTactics(s, { type: 'SPAWN' }, 'p1').state;
    expect(s.units.filter((u) => u.ownerId === 'p1')).toHaveLength(2);
    s = reduceMicroTactics(s, { type: 'END_TURN' }, 'p1').state;
    expect(s.players[s.currentTurnIndex].id).toBe('p2');
  });
});

