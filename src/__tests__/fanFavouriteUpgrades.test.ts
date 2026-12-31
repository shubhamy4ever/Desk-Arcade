import { describe, expect, it } from 'vitest';
import {
  createInitialTeenPattiState,
  projectTeenPatti,
  reduceTeenPatti,
} from '../games/teen-patti/logic';
import {
  createInitialSquaresState,
  getSquaresBotAction,
  makeCalibratedLayout,
  reduceSquaresArea,
} from '../games/squares-area/logic';
import { createInitialSmileyState, reduceSmiley } from '../games/smileys-memory/logic';
import {
  createInitialShadowLiveState,
  projectShadowLive,
  reduceShadowLive,
} from '../games/shadow-stalk-live/logic';
import { createInitialConnect4State } from '../games/connect-4/logic';
import { createInitialQuoridorState } from '../games/quoridor/logic';
import { createInitialLdState } from '../games/liars-dice/logic';
import { createInitialSkullState } from '../games/skull-and-roses/logic';
import { createInitialCallBreakState } from '../games/call-break/logic';
import type { RoomPlayer } from '../types/protocol';

const makePlayers = (n: number): RoomPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A855F7', '#FBBF24'][i % 4],
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Fan-Favourite Upgrades', () => {
  it('Teen Patti supports Side-Show (private pair reveal + loser packed) and Show', () => {
    let s = createInitialTeenPattiState(makePlayers(3), {
      bootAnte: 20,
      startingChips: 1000,
      sideShowEnabled: true,
      maxChaal: 320,
    });
    expect(s.pot).toBe(60);
    // P1 sees & plays Chaal, P2 sees & requests Side-Show against P1
    s = reduceTeenPatti(s, { type: 'SEE' }, 'p1').state;
    s = reduceTeenPatti(s, { type: 'CHAAL' }, 'p1').state;
    s = reduceTeenPatti(s, { type: 'SEE' }, 'p2').state;
    expect(projectTeenPatti(s, 'p2').canSideShow).toBe(true);
    s = reduceTeenPatti(s, { type: 'SIDE_SHOW_REQUEST' }, 'p2').state;
    expect(s.pendingSideShow?.targetId).toBe('p1');
    s = reduceTeenPatti(s, { type: 'SIDE_SHOW_RESPOND', accept: true }, 'p1').state;
    expect(s.players.filter((p) => !p.packed)).toHaveLength(2);
    // SECURITY: P3 must NOT see the private Side-Show cards!
    expect(projectTeenPatti(s, 'p3').mySideShowReveal).toBeNull();
    expect(projectTeenPatti(s, 'p1').mySideShowReveal).not.toBeNull();
    expect(projectTeenPatti(s, 'p2').mySideShowReveal).not.toBeNull();
    // Now 2 players left -> Show is available!
    const alive = s.players.filter((p) => !p.packed);
    const activeId = s.players[s.currentTurnIndex].id;
    expect(alive.map((x) => x.id)).toContain(activeId);
    expect(projectTeenPatti(s, activeId).canShow).toBe(true);
    s = reduceTeenPatti(s, { type: 'SHOW' }, activeId).state;
    expect(s.winnerId).toBeTruthy();
  });

  it('Squares insane mode generates tight 0.5%–1.9% layouts and bots never skip reveal', () => {
    const layout = makeCalibratedLayout(() => 0.42, 'insane');
    const sorted = [...layout.areas].sort((a, b) => b - a);
    expect(sorted[0] - sorted[1]).toBeLessThanOrEqual(2.0);
    expect(sorted[0]).toBeGreaterThan(sorted[1]);

    let s = createInitialSquaresState(makePlayers(2), { rounds: 5, complexity: 'insane', revealSeconds: 5 });
    s = reduceSquaresArea(s, { type: 'PICK', index: 0 }, 'p1').state;
    s = reduceSquaresArea(s, { type: 'PICK', index: 1 }, 'p2').state;
    expect(s.phase).toBe('reveal');
    expect(getSquaresBotAction(s, 'p1', 'smart')).toBeNull();
  });

  it('Smileys escalates shell count, speed, and double-pair swapWaves by round', () => {
    let s = createInitialSmileyState(makePlayers(3), { rounds: 5, speed: 'turbo', extraShells: true });
    const r1Dur = s.swapDurationMs;
    const r1Cups = s.cupOrder.length;
    for (let r = 1; r <= 2; r++) {
      s = reduceSmiley(s, { type: 'START_SHUFFLE' }, 'p1').state;
      s = reduceSmiley(s, { type: 'START_PICK' }, 'p1').state;
      for (const p of s.players) s = reduceSmiley(s, { type: 'PICK', slot: 0 }, p.id).state;
      s = reduceSmiley(s, { type: 'NEXT_ROUND' }, 'p1').state;
    }
    expect(s.round).toBe(3);
    expect(s.swapDurationMs).toBeLessThan(r1Dur);
    expect(s.cupOrder.length).toBeGreaterThanOrEqual(r1Cups);
    expect(s.swapWaves.length).toBeGreaterThan(10);
  });

  it('Shadow Stalk Live hides cloaked/out-of-cone hiders and supports abilities & catch', () => {
    let s = createInitialShadowLiveState(makePlayers(3), {
      mapId: 'courtyard',
      durationSec: 60,
      visionMode: 'narrow',
      abilitiesEnabled: true,
    });
    // Seeker shouldn't see far-corner hiders at start
    const seekerView = projectShadowLive(s, 'p1');
    expect(seekerView.players[1].x).toBeNull();
    // Hider activates Cloak & Smoke & Decoy
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'cloak' }, 'p2').state;
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'smoke' }, 'p2').state;
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'decoy' }, 'p2').state;
    expect(s.smokes).toHaveLength(1);
    expect(s.decoys).toHaveLength(1);
    // Seeker triggers Radar & Dash
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'radar' }, 'p1').state;
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'dash' }, 'p1').state;
    expect(s.players[0].dashMs).toBeGreaterThan(0);
    // Tick simulation safely
    s = reduceShadowLive(s, { type: 'TICK_SIM', dtMs: 50 }, 'p1').state;
    expect(s.elapsedMs).toBe(50);
    expect(s.keys).toHaveLength(3);
    expect(s.escapeOpen).toBe(false);

    // Test Golden Key collection unlocks Escape Gate
    s = {
      ...s,
      players: s.players.map((p) => (p.id === 'p2' ? { ...p, x: s.keys[0].x, y: s.keys[0].y, cloakMs: 0 } : p)),
      keys: s.keys.map((k, idx) => (idx > 0 ? { ...k, collected: true } : k)),
    };
    s = reduceShadowLive(s, { type: 'TICK_SIM', dtMs: 50 }, 'p1').state;
    expect(s.keys[0].collected).toBe(true);
    expect(s.escapeOpen).toBe(true);

    // Test teammate rescue clears caught flag
    s = {
      ...s,
      elapsedMs: 5000,
      players: s.players.map((p) => {
        if (p.id === 'p2') return { ...p, caught: true, caughtAtMs: 1000, x: 100, y: 100 };
        if (p.id === 'p3') return { ...p, caught: false, x: 108, y: 100 };
        return p;
      }),
    };
    s = reduceShadowLive(s, { type: 'TICK_SIM', dtMs: 50 }, 'p1').state;
    expect(s.players[1].caught).toBe(false);
    expect(s.players[2].rescues).toBe(1);

    // Test Vent teleport (Hider jumps from vent A1 to paired vent A2)
    const va1 = s.vents[0];
    const va2 = s.vents.find((v) => v.id === va1.pairId)!;
    s = {
      ...s,
      players: s.players.map((p) => (p.id === 'p2' ? { ...p, x: va1.x, y: va1.y, ventCdMs: 0 } : p)),
    };
    s = reduceShadowLive(s, { type: 'ABILITY', kind: 'vent' }, 'p2').state;
    expect(s.players[1].x).toBe(va2.x);
    expect(s.players[1].y).toBe(va2.y);

    // Test Auto Large Map for 5+ players
    const big = createInitialShadowLiveState(makePlayers(6), { mapId: 'hostel', mapSize: 'auto' });
    expect(big.arenaW).toBe(780);
    expect(big.arenaH).toBe(560);
  });

  it('Custom lobby configs apply cleanly across fan-favourite games', () => {
    const p2 = makePlayers(2);
    const p4 = makePlayers(4);
    expect(createInitialConnect4State(p2, { cols: 9, rows: 7, target: 5 }).grid[0]).toHaveLength(9);
    expect(createInitialQuoridorState(p2, { wallsPerPlayer: 14 }).players[0].wallsLeft).toBe(14);
    expect(createInitialLdState(p2, { startingDice: 3, wildOnes: false }).players[0].dice).toHaveLength(3);
    expect(createInitialSkullState(p2, { pointsToWin: 3 }).config?.pointsToWin).toBe(3);
    expect(createInitialCallBreakState(p4, { rounds: 3 }).maxRounds).toBe(3);
  });
});

