import { describe, expect, it } from 'vitest';
import { createHostRoom, hostReduce } from '../engine/hostEngine';
import { GAME_PLUGIN_MAP, GAME_PLUGINS } from '../games/registry';
import type { BotDifficulty, RoomPlayer } from '../types/protocol';

function makeBots(count: number): RoomPlayer[] {
  const colors = ['#22D3EE', '#F43F5E', '#A855F7', '#FBBF24', '#10B981', '#F97316', '#38BDF8', '#EC4899'];
  return Array.from({ length: count }, (_, i) => ({
    playerId: `bot_${i + 1}`,
    nickname: `Bot ${i + 1}`,
    color: colors[i % colors.length],
    emoji: '🤖',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    isBot: true,
    lastSeenAt: 0,
  }));
}

describe('Automated Bot Soak Test (All Registered Games)', () => {
  const MAX_STEPS = 200;
  const DIFFICULTIES: BotDifficulty[] = ['chill', 'normal', 'smart'];

  it('registers all 76 curated games with bot hooks', () => {
    expect(GAME_PLUGINS.length).toBeGreaterThanOrEqual(76);
    for (const plugin of GAME_PLUGINS) {
      const hasBot = Boolean(plugin.getBotAction || plugin.getBotMove || plugin.getAutoMove);
      expect(hasBot, `${plugin.id} is missing a bot/auto move handler`).toBe(true);
    }
  });

  for (const plugin of GAME_PLUGINS) {
    it(`soaks ${plugin.id} (${plugin.name}) with all-bot players and verifies incrementing lastAction`, () => {
      const playerCount = Math.max(plugin.minPlayers, Math.min(plugin.maxPlayers, plugin.minPlayers >= 4 ? 4 : 3));
      const players = makeBots(playerCount);
      const difficulty = DIFFICULTIES[plugin.id.length % DIFFICULTIES.length];

      // Build a real HostRoomState so we verify the exact hostEngine lastAction pipeline!
      let room = createHostRoom(players[0], GAME_PLUGINS, plugin.id);
      for (const p of players.slice(1)) {
        room = hostReduce(
          room,
          { type: 'PLAYER_JOIN', connectionId: null, profile: p },
          GAME_PLUGIN_MAP
        ).state;
      }
      room = hostReduce(
        room,
        { type: 'START_GAME', requesterPlayerId: players[0].playerId },
        GAME_PLUGIN_MAP
      ).state;

      expect(room.activeGame).toBeTruthy();

      // Verify projection succeeds for every bot without throwing
      let state = room.activeGame!.state;
      for (const bot of players) {
        const view = plugin.projectForPlayer(state, bot.playerId);
        expect(view).toBeDefined();
      }

      let validActions = 0;
      let stallSteps = 0;
      let prevEventId = 0;
      let sawLastAction = false;

      const applyViaHost = (pid: string, move: unknown): boolean => {
        const res = hostReduce(
          room,
          { type: 'GAME_ACTION', playerId: pid, action: move },
          GAME_PLUGIN_MAP
        );
        if (res.error || !res.state.activeGame) return false;
        const la = res.state.activeGame.lastAction;
        if (la) {
          expect(la.verb.trim().length, `${plugin.id} emitted empty lastAction.verb`).toBeGreaterThan(0);
          expect(la.eventId, `${plugin.id} did not increment lastAction.eventId`).toBeGreaterThanOrEqual(prevEventId);
          if (la.eventId > prevEventId) {
            prevEventId = la.eventId;
            sawLastAction = true;
          }
        }
        room = res.state;
        state = room.activeGame!.state;
        return true;
      };

      for (let step = 0; step < MAX_STEPS; step++) {
        const winner = plugin.getWinnerId(state);
        if (winner !== null) break;

        const turnOwner = plugin.getCurrentTurnPlayerId
          ? plugin.getCurrentTurnPlayerId(state)
          : null;

        const pickMove = (pid: string) =>
          plugin.getBotAction
            ? plugin.getBotAction(state, pid, difficulty)
            : plugin.getBotMove
              ? plugin.getBotMove(state, pid)
              : plugin.getAutoMove
                ? plugin.getAutoMove(state, pid)
                : null;

        let actedThisStep = false;

        if (turnOwner) {
          let move = pickMove(turnOwner);
          if (!move && plugin.getAutoMove) {
            move = plugin.getAutoMove(state, turnOwner);
          }
          if (move && applyViaHost(turnOwner, move)) {
            validActions += 1;
            actedThisStep = true;
          } else if (plugin.getAutoMove) {
            const fallback = plugin.getAutoMove(state, turnOwner);
            if (fallback && applyViaHost(turnOwner, fallback)) {
              validActions += 1;
              actedThisStep = true;
            }
          }
        } else {
          for (const bot of players) {
            if (plugin.getWinnerId(state) !== null) break;
            const move = plugin.getBotAction
              ? plugin.getBotAction(state, bot.playerId, difficulty)
              : plugin.getBotMove
                ? plugin.getBotMove(state, bot.playerId)
                : plugin.getAutoMove
                  ? plugin.getAutoMove(state, bot.playerId)
                  : null;
            const resolved = move ?? (stallSteps >= 1 && plugin.getAutoMove ? plugin.getAutoMove(state, bot.playerId) : null);
            if (!resolved) continue;
            if (applyViaHost(bot.playerId, resolved)) {
              validActions += 1;
              actedThisStep = true;
            }
          }
        }

        if (!actedThisStep) {
          stallSteps += 1;
          if (stallSteps > 10) {
            break;
          }
        } else {
          stallSteps = 0;
        }
      }

      const winnerAfter = plugin.getWinnerId(state);
      expect(validActions > 0 || winnerAfter !== null, `${plugin.id} executed 0 valid bot actions`).toBe(true);
      if (validActions > 0) {
        expect(sawLastAction, `${plugin.id} never emitted a lastAction event`).toBe(true);
      }
      const finalView = plugin.projectForPlayer(state, players[0].playerId);
      expect(finalView).toBeDefined();
    });
  }
});

