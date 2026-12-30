import { describe, expect, it } from 'vitest';
import {
  SAFE_DEFAULT_HS_CONFIG,
  createInitialHsState,
  getHsBotMove,
  projectHsForPlayer,
  reduceHs,
} from '../games/hide-and-seek/logic';
import type { RoomPlayer } from '../types/protocol';

const makePlayers = (n: number): RoomPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: '#22D3EE',
    emoji: '🎮',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Neon Hide & Seek', () => {
  it('hides hiders outside flashlight range from the seeker', () => {
    const base = createInitialHsState(makePlayers(2), SAFE_DEFAULT_HS_CONFIG, () => 0.1);
    const seeker = base.players.find((p) => p.role === 'seeker')!;
    const hider = base.players.find((p) => p.role === 'hider')!;
    const far = {
      ...base,
      players: base.players.map((p) =>
        p.id === seeker.id ? { ...p, r: 3, c: 3 } : { ...p, r: 0, c: 0 }
      ),
    };
    const seekerView = projectHsForPlayer(far, seeker.id);
    const hiderInView = seekerView.players.find((p) => p.id === hider.id)!;
    expect(hiderInView.r).toBeNull();
    expect(hiderInView.c).toBeNull();
    expect(seekerView.proximityHint).toBe('cold');
    expect(getHsBotMove(far, seeker.id)).not.toBeNull();
  });

  it('supports catching hiders and triggering decoy traps', () => {
    const base = createInitialHsState(makePlayers(2), SAFE_DEFAULT_HS_CONFIG, () => 0.1);
    const seeker = base.players.find((p) => p.role === 'seeker')!;
    const hider = base.players.find((p) => p.role === 'hider')!;
    const setup = {
      ...base,
      currentTurnIndex: base.players.findIndex((p) => p.id === hider.id),
      players: base.players.map((p) =>
        p.id === seeker.id ? { ...p, r: 3, c: 3 } : { ...p, r: 3, c: 4 }
      ),
    };
    // Hider drops decoy on (3,4)
    const afterDecoy = reduceHs(setup, { type: 'DROP_DECOY' }, hider.id).state;
    expect(afterDecoy.decoys).toHaveLength(1);

    // Move hider out via wait? No, test direct seeker step onto hider tile!
    const seekerTurn = {
      ...afterDecoy,
      currentTurnIndex: afterDecoy.players.findIndex((p) => p.id === seeker.id),
    };
    const caught = reduceHs(seekerTurn, { type: 'MOVE', r: 3, c: 4 }, seeker.id).state;
    expect(caught.decoys[0].triggered).toBe(true);
    expect(caught.players.find((p) => p.id === hider.id)?.caught).toBe(true);
    expect(caught.winnerId).toBe(seeker.id);
  });
});

