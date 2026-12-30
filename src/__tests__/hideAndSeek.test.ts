import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HS_CONFIG,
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
    emoji: '😎',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));

describe('Hide & Seek (Spot & Decoy)', () => {
  it('hides secret spots from seeker and resolves decoy + catch', () => {
    let s = createInitialHsState(makePlayers(3), DEFAULT_HS_CONFIG);
    s = reduceHs(s, { type: 'HIDE', spotId: 'bed' }, 'p2').state;
    s = reduceHs(s, { type: 'DECOY', spotId: 'sofa' }, 'p2').state;
    s = reduceHs(s, { type: 'HIDE', spotId: 'closet' }, 'p3').state;
    expect(s.phase).toBe('seek');

    const seekerView = projectHsForPlayer(s, 'p1');
    expect(seekerView.players.find((p) => p.id === 'p2')?.spotId).toBeNull();
    expect(seekerView.players.find((p) => p.id === 'p3')?.spotId).toBeNull();
    expect(getHsBotMove(s, 'p1')).not.toBeNull();

    s = reduceHs(s, { type: 'CHECK_SPOT', spotId: 'sofa' }, 'p1').state;
    expect(s.revealedSpots.sofa.outcome).toBe('decoy');
    expect(s.players.find((p) => p.id === 'p2')?.score).toBe(40);

    s = reduceHs(s, { type: 'CHECK_SPOT', spotId: 'bed' }, 'p1').state;
    expect(s.revealedSpots.bed.outcome).toBe('caught');
    expect(s.players.find((p) => p.id === 'p2')?.caught).toBe(true);
    expect(s.players.find((p) => p.id === 'p1')?.score).toBe(100);
  });
});
