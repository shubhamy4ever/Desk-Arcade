import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SS_CONFIG,
  createInitialSsState,
  getSsBotMove,
  projectSsForPlayer,
  reduceSs,
} from '../games/shadow-stalk/logic';
import type { RoomPlayer } from '../types/protocol';

const makePlayers = (n: number): RoomPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: '#22D3EE',
    emoji: '😎',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Shadow Stalk (Tactical Turn-Based Hide & Seek)', () => {
  it('hides hiders in fog-of-war and supports Shadow Cloak & Listen skills', () => {
    const base = createInitialSsState(makePlayers(2), DEFAULT_SS_CONFIG, () => 0.1);
    const seeker = base.players.find((p) => p.role === 'seeker')!;
    const hider = base.players.find((p) => p.role === 'hider')!;
    const setup = {
      ...base,
      currentTurnIndex: base.players.findIndex((p) => p.id === hider.id),
      players: base.players.map((p) =>
        p.id === seeker.id ? { ...p, r: 3, c: 3 } : { ...p, r: 0, c: 0 }
      ),
    };
    const seekerView = projectSsForPlayer(setup, seeker.id);
    expect(seekerView.players.find((p) => p.id === hider.id)?.r).toBeNull();
    expect(seekerView.proximityHint).toBe('cold');

    // Hider activates Shadow Cloak
    const cloaked = reduceSs(setup, { type: 'SHADOW_CLOAK' }, hider.id).state;
    expect(cloaked.players.find((p) => p.id === hider.id)?.cloakedTurns).toBeGreaterThan(0);

    // Seeker uses Listen skill & bot produces a valid move
    const listened = reduceSs(cloaked, { type: 'LISTEN' }, seeker.id).state;
    expect(listened.players.find((p) => p.id === seeker.id)?.listenLeft).toBe(0);
    expect(getSsBotMove(listened, seeker.id)).not.toBeNull();
  });
});

