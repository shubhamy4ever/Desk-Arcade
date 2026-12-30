import { describe, expect, it } from 'vitest';
import {
  createHostRoom,
  hostReduce,
  projectStateForPlayer,
} from '../engine/hostEngine';
import { GAME_PLUGIN_MAP, GAME_PLUGINS } from '../games/registry';
import type { BluffPublicView } from '../games/bluff/logic';

describe('Authoritative Host Engine', () => {
  it('supports join, disconnect, and seamless reconnect preserving exact seat and secret state isolation', () => {
    let room = createHostRoom(
      { playerId: 'host_1', nickname: 'Host', color: '#22D3EE', emoji: '⚡' },
      GAME_PLUGINS,
      'bluff'
    );

    // Guest joins with same color -> auto-assigned a distinct color
    room = hostReduce(
      room,
      {
        type: 'PLAYER_JOIN',
        connectionId: 'conn_a',
        profile: { playerId: 'guest_1', nickname: 'Maya', color: '#22D3EE', emoji: '🦊' },
      },
      GAME_PLUGIN_MAP
    ).state;

    expect(room.players).toHaveLength(2);
    expect(room.players[1].color.toUpperCase()).not.toBe('#22D3EE');

    // Non-host cannot start match
    const unauthorizedStart = hostReduce(
      room,
      { type: 'START_GAME', requesterPlayerId: 'guest_1' },
      GAME_PLUGIN_MAP
    );
    expect(unauthorizedStart.error).toMatch(/Only the host/i);

    // Host starts Bluff
    room = hostReduce(
      room,
      { type: 'START_GAME', requesterPlayerId: 'host_1' },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.phase).toBe('playing');

    // Verify per-player secret state projection
    const hostView = projectStateForPlayer(room, 'host_1', GAME_PLUGIN_MAP).activeGame!
      .view as BluffPublicView;
    const guestView = projectStateForPlayer(room, 'guest_1', GAME_PLUGIN_MAP).activeGame!
      .view as BluffPublicView;
    const hostCardIds = hostView.myHand.map((c) => c.id);
    const guestSerialized = JSON.stringify(guestView);
    for (const id of hostCardIds) {
      expect(guestSerialized).not.toContain(id);
    }

    // Guest briefly drops Wi-Fi
    room = hostReduce(
      room,
      { type: 'PLAYER_DISCONNECT', connectionId: 'conn_a' },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.players[1].isConnected).toBe(false);
    expect(room.players[1].seat).toBe(1);

    // Guest reconnects on a new socket connectionId -> rebinds exact seat!
    room = hostReduce(
      room,
      {
        type: 'PLAYER_JOIN',
        connectionId: 'conn_b',
        profile: { playerId: 'guest_1', nickname: 'Maya', color: '#F43F5E', emoji: '🦊' },
      },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.players).toHaveLength(2);
    expect(room.players[1].isConnected).toBe(true);
    expect(room.players[1].seat).toBe(1);
    expect(room.connectionToPlayerId['conn_b']).toBe('guest_1');

    // Game log records match start and public Bluff drops without leaking secret card IDs
    const hostCard = hostView.myHand[0];
    room = hostReduce(
      room,
      {
        type: 'GAME_ACTION',
        playerId: 'host_1',
        action: { type: 'DROP_CARDS', cardIds: [hostCard.id], declaredRank: 'A' },
      },
      GAME_PLUGIN_MAP
    ).state;
    const guestSnap = projectStateForPlayer(room, 'guest_1', GAME_PLUGIN_MAP).activeGame!;
    expect(guestSnap.log.length).toBeGreaterThanOrEqual(2);
    expect(guestSnap.log[guestSnap.log.length - 1].text).toContain('dropped 1 card as A');
    expect(JSON.stringify(guestSnap.log)).not.toContain(hostCard.id);
  });
});

