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
    expect(guestSnap.lastAction?.verb).toContain('claimed 1× A');
    expect(guestSnap.lastAction?.eventId).toBe(1);
  });

  it('converts mid-match kicked players to Bots and auto-acts for disconnected simultaneous players', () => {
    let room = createHostRoom(
      { playerId: 'host_1', nickname: 'Host', color: '#22D3EE', emoji: '⚡' },
      GAME_PLUGINS,
      'silent-undercover'
    );
    for (const [id, name, conn] of [
      ['p2', 'Alice', 'c2'],
      ['p3', 'Bob', 'c3'],
    ] as const) {
      room = hostReduce(
        room,
        { type: 'PLAYER_JOIN', connectionId: conn, profile: { playerId: id, nickname: name, color: '#F43F5E', emoji: '🦊' } },
        GAME_PLUGIN_MAP
      ).state;
    }
    room = hostReduce(room, { type: 'START_GAME', requesterPlayerId: 'host_1' }, GAME_PLUGIN_MAP).state;

    // Mid-match kick converts Bob to a Bot instead of deleting him from room.players!
    room = hostReduce(
      room,
      { type: 'PLAYER_KICK', requesterPlayerId: 'host_1', targetPlayerId: 'p3' },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.players).toHaveLength(3);
    const kicked = room.players.find((p) => p.playerId === 'p3')!;
    expect(kicked.isBot).toBe(true);
    expect(kicked.isConnected).toBe(false);
    expect(kicked.nickname).toContain('(Bot)');

    // Disconnect Alice and trigger Host AFK auto-act in simultaneous Undercover!
    room = hostReduce(room, { type: 'PLAYER_DISCONNECT', connectionId: 'c2' }, GAME_PLUGIN_MAP).state;
    const beforeEventId = room.activeGame!.actionEventId;
    room = hostReduce(
      room,
      { type: 'FORCE_SKIP_TURN', requesterPlayerId: 'host_1', afkOnly: true },
      GAME_PLUGIN_MAP
    ).state;
    expect(room.activeGame!.actionEventId).toBeGreaterThan(beforeEventId);
    expect(room.activeGame!.log.some((l) => l.text.includes('Auto-acted for disconnected'))).toBe(true);
  });

  it('awards Party Cup +3/+2/+1 strictly from getRankings (and +3 winner-only when absent)', () => {
    const mockPlugin = {
      id: 'mock-ranked',
      name: 'Mock',
      tagline: '',
      category: 'grid' as const,
      playStyle: 'silent' as const,
      rulesSummary: [],
      minPlayers: 3,
      maxPlayers: 4,
      icon: '🎮',
      accentColor: '#FFF',
      defaultConfig: {},
      createInitialState: () => ({ winner: null as string | null }),
      reduce: (_s: { winner: string | null }, a: { winner: string }) => ({ state: { winner: a.winner } }),
      projectForPlayer: (s: { winner: string | null }) => s,
      getWinnerId: (s: { winner: string | null }) => s.winner,
      getRankings: () => ['p3', 'p2', 'p1'], // P3 won, P2 2nd, P1 3rd (opposite of seat order!)
      renderBoard: () => null,
    };
    const unrankedPlugin = { ...mockPlugin, id: 'mock-unranked', getRankings: undefined };
    const map = new Map<string, any>([
      ['mock-ranked', mockPlugin],
      ['mock-unranked', unrankedPlugin],
    ]);

    let room = createHostRoom(
      { playerId: 'p1', nickname: 'P1', color: '#22D3EE', emoji: '1' },
      [mockPlugin, unrankedPlugin],
      'mock-ranked'
    );
    room = hostReduce(room, { type: 'PLAYER_JOIN', connectionId: null, profile: { playerId: 'p2', nickname: 'P2', color: '#F43F5E', emoji: '2' } }, map).state;
    room = hostReduce(room, { type: 'PLAYER_JOIN', connectionId: null, profile: { playerId: 'p3', nickname: 'P3', color: '#A3E635', emoji: '3' } }, map).state;
    room = hostReduce(room, { type: 'START_TOURNAMENT', requesterPlayerId: 'p1', gameIds: ['mock-ranked', 'mock-unranked'] }, map).state;

    // Round 1 (ranked): P3=+3, P2=+2, P1=+1
    room = hostReduce(room, { type: 'GAME_ACTION', playerId: 'p3', action: { winner: 'p3' } }, map).state;
    expect(room.tournament!.scores).toEqual({ p1: 1, p2: 2, p3: 3 });

    // Round 2 (unranked): ONLY winner (P2) gets +3; zero arbitrary seat-order points!
    room = hostReduce(room, { type: 'NEXT_TOURNAMENT_GAME', requesterPlayerId: 'p1' }, map).state;
    room = hostReduce(room, { type: 'GAME_ACTION', playerId: 'p2', action: { winner: 'p2' } }, map).state;
    expect(room.tournament!.scores).toEqual({ p1: 1, p2: 5, p3: 3 });
    expect(room.tournament!.championId).toBe('p2');
  });
});

