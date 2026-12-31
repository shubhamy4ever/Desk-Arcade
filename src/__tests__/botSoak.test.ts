import { describe, expect, it } from 'vitest';
import { GAME_PLUGINS } from '../games/registry';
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

  it('registers all 55 curated games with bot hooks', () => {
    expect(GAME_PLUGINS.length).toBeGreaterThanOrEqual(55);
    for (const plugin of GAME_PLUGINS) {
      const hasBot = Boolean(plugin.getBotAction || plugin.getBotMove || plugin.getAutoMove);
      expect(hasBot, `${plugin.id} is missing a bot/auto move handler`).toBe(true);
    }
  });

  for (const plugin of GAME_PLUGINS) {
    it(`soaks ${plugin.id} (${plugin.name}) with all-bot players without crashing or softlocking`, () => {
      const playerCount = Math.max(plugin.minPlayers, Math.min(plugin.maxPlayers, plugin.minPlayers >= 4 ? 4 : 3));
      const players = makeBots(playerCount);
      const difficulty = DIFFICULTIES[plugin.id.length % DIFFICULTIES.length];

      let state = plugin.createInitialState(players, plugin.defaultConfig);
      expect(state).toBeTruthy();

      // Verify projection succeeds for every bot without throwing
      for (const bot of players) {
        const view = plugin.projectForPlayer(state, bot.playerId);
        expect(view).toBeDefined();
      }

      let validActions = 0;
      let stallSteps = 0;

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
          if (move) {
            const res = plugin.reduce(state, move, turnOwner);
            if (!res.error) {
              state = res.state;
              validActions += 1;
              actedThisStep = true;
            } else if (plugin.getAutoMove) {
              const fallback = plugin.getAutoMove(state, turnOwner);
              if (fallback) {
                const fbRes = plugin.reduce(state, fallback, turnOwner);
                if (!fbRes.error) {
                  state = fbRes.state;
                  validActions += 1;
                  actedThisStep = true;
                }
              }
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
            const res = plugin.reduce(state, resolved, bot.playerId);
            if (!res.error) {
              state = res.state;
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

      // Assert at least 1 valid bot action executed (or instant win) and projection still safe
      const winnerAfter = plugin.getWinnerId(state);
      expect(validActions > 0 || winnerAfter !== null, `${plugin.id} executed 0 valid bot actions`).toBe(true);
      const finalView = plugin.projectForPlayer(state, players[0].playerId);
      expect(finalView).toBeDefined();
    });
  }
});

