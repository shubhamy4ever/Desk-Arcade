import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  EyeOff,
  HelpCircle,
  LogOut,
  MessageSquare,
  MoreVertical,
  RotateCcw,
  ScrollText,
  SkipForward,
  Timer,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playSfx } from '../audio/sfxEngine';
import { getGamePlugin } from '../games/registry';
import type { GameBoardProps } from '../games/types';
import { useGameStore } from '../store/gameStore';
import { QUICK_REACTIONS, type ReactionEvent, type RoomPublicView } from '../types/protocol';
import { ChatDrawer } from './ChatDrawer';
import { GameErrorBoundary } from './GameErrorBoundary';
import { GameLogDrawer } from './GameLogDrawer';
import { ReactionOverlay } from './ReactionOverlay';
import { RulesModal } from './RulesModal';

const NOOP_DISPATCH = () => {};

const OPEN_BOARD_TURN_GAMES = new Set([
  'chain-reaction',
  'connect-4',
  'dots-and-boxes',
  'quoridor',
  'ultimate-ttt',
  'onitama',
  'sos',
  'ludo',
  'snakes-ladders',
  'chowka-bara',
  'memory-cards',
  'crocodile-chomp',
  'pool-billiards',
  'pen-fight',
  'carrom',
  'pocket-tanks',
  'jenga',
  'frogs',
]);

/**
 * Atomic turn timer badge subscribing strictly to turnDeadline in Zustand.
 * Ticking down every 250ms NEVER re-renders GameShell or the active game board!
 */
const TurnTimerBadge: React.FC = React.memo(() => {
  const deadline = useGameStore((s) => s.turnDeadline);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    if (!deadline) {
      setRemainingSec(null);
      return;
    }
    let lastTicked = -1;
    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSec((prev) => (prev === next ? prev : next));
      if (next > 0 && next <= 3 && next !== lastTicked) {
        lastTicked = next;
        playSfx('tick');
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadline]);

  if (remainingSec === null) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-mono font-bold border ${
        remainingSec <= 5
          ? 'border-rose-500/60 bg-rose-500/20 text-rose-300 animate-pulse'
          : 'border-slate-700 bg-slate-900 text-cyan-300'
      }`}
    >
      <Timer className="h-3 w-3" />
      {remainingSec}s
    </span>
  );
});

const LAST_ACTION_TONE: Record<'neutral' | 'good' | 'danger' | 'special', string> = {
  neutral: 'text-slate-200',
  good: 'text-emerald-300',
  danger: 'text-rose-300',
  special: 'text-amber-300',
};

/**
 * Fixed-height (32px) Last Move Bar subscribing strictly to lastAction in Zustand.
 * Keyed on eventId for crisp pop animation with ZERO layout shift on 360px phones!
 */
const LastActionBar: React.FC = React.memo(() => {
  const lastAction = useGameStore((s) => s.lastAction);
  return (
    <div className="h-8 px-3 border-b border-slate-800/50 bg-[#0D111A] flex items-center justify-center overflow-hidden shrink-0 tabular-nums">
      {lastAction ? (
        <div
          key={lastAction.eventId}
          className="flex items-center gap-1.5 min-w-0 text-[11px] font-bold animate-fade-in"
        >
          <span className="text-slate-500 uppercase tracking-wider text-[9px] shrink-0">
            Last
          </span>
          <span className="text-white truncate max-w-[96px] shrink-0">
            {lastAction.actorName}
          </span>
          <span className={`truncate ${LAST_ACTION_TONE[lastAction.tone]}`}>
            {lastAction.verb}
          </span>
        </div>
      ) : (
        <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest">
          Waiting for first move…
        </span>
      )}
    </div>
  );
});

const MemoBoardSlot = React.memo(
  ({
    Board,
    view,
    myPlayerId,
    isHost,
    dispatch,
    events,
  }: {
    Board: React.FC<GameBoardProps<any, any>>;
    view: unknown;
    myPlayerId: string;
    isHost: boolean;
    dispatch: (action: unknown) => void;
    events: RoomPublicView['activeGame'] extends infer G
      ? G extends { events: infer E }
        ? E
        : never
      : never;
  }) => (
    <Board
      view={view}
      myPlayerId={myPlayerId}
      isHost={isHost}
      dispatch={dispatch}
      events={events}
    />
  )
);

interface GameShellProps {
  room: RoomPublicView;
  myPlayerId: string;
  isHost: boolean;
  isPassAndPlay?: boolean;
  isMatchOver?: boolean;
  onSelectPassPlayPlayer?: (playerId: string) => void;
  soundEnabled: boolean;
  soundVolume?: number;
  serverIp?: string;
  onToggleSound: () => void;
  onChangeSoundVolume?: (volume: number) => void;
  reactions: ReactionEvent[];
  onDispatchAction: (action: unknown) => void;
  onSendReaction: (emoji: string) => void;
  onSendChat: (text: string, isPing?: boolean) => void;
  onForceSkip: (afkOnly?: boolean) => void;
  onToggleBossKey: () => void;
  onShowResults?: () => void;
  onPlayAgain?: () => void;
  onNextTournamentGame?: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
}

export const GameShell: React.FC<GameShellProps> = ({
  room,
  myPlayerId,
  isHost,
  isPassAndPlay,
  isMatchOver,
  onSelectPassPlayPlayer,
  soundEnabled,
  serverIp,
  onToggleSound,
  reactions,
  onDispatchAction,
  onSendReaction,
  onSendChat,
  onForceSkip,
  onToggleBossKey,
  onShowResults,
  onPlayAgain,
  onNextTournamentGame,
  onBackToLobby,
  onLeave,
}) => {
  const [logOpen, setLogOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [verdictVisible, setVerdictVisible] = useState(false);
  const [verdictPeeking, setVerdictPeeking] = useState(false);
  const [seenLogCount, setSeenLogCount] = useState(0);
  const [seenChatCount, setSeenChatCount] = useState(0);
  const [handoffRevealedFor, setHandoffRevealedFor] = useState<string | null>(null);
  const [handoffDelayedReady, setHandoffDelayedReady] = useState(true);
  const [turnFlashKey, setTurnFlashKey] = useState<string | null>(null);

  const active = room.activeGame;
  const plugin = active ? getGamePlugin(active.gameId) : undefined;
  const Board = plugin?.renderBoard;
  const logEntries = active?.log ?? [];
  const latestEntry = logEntries.length > 0 ? logEntries[logEntries.length - 1] : null;
  const hasUnreadLog = !logOpen && logEntries.length > seenLogCount;
  const hasUnreadChat = !chatOpen && room.chat.length > seenChatCount;
  const hasDisconnectedPlayer = room.players.some((p) => !p.isBot && !p.isConnected);
  const isSpectator = room.spectators.some((s) => s.playerId === myPlayerId);
  const turnOwner = active?.turnOwnerId
    ? room.players.find((p) => p.playerId === active.turnOwnerId)
    : undefined;
  const isTurnBasedGame = Boolean(plugin?.getCurrentTurnPlayerId);
  const isLiveGame = Boolean(
    plugin &&
      !plugin.getCurrentTurnPlayerId &&
      (plugin.category === 'arcade' ||
        plugin.category === 'physics' ||
        plugin.id === 'snake-battle' ||
        plugin.id === 'minesweeper-battle')
  );
  const localHumanPlayers = isPassAndPlay
    ? room.players.filter((p) => !p.isBot)
    : [];
  const activePassPlayer =
    isPassAndPlay && !isLiveGame && !turnOwner && localHumanPlayers.length > 1
      ? room.players.find((p) => p.playerId === myPlayerId)
      : undefined;
  const activeHandoffPlayer =
    !isLiveGame && turnOwner && !turnOwner.isBot ? turnOwner : activePassPlayer;
  const isOpenBoardTurnGame = Boolean(active && OPEN_BOARD_TURN_GAMES.has(active.gameId));
  const needsHandoff = Boolean(
    isPassAndPlay &&
      !isLiveGame &&
      !isMatchOver &&
      activeHandoffPlayer &&
      handoffRevealedFor !== activeHandoffPlayer.playerId &&
      handoffDelayedReady
  );
  const winnerPlayer = isMatchOver && active?.winnerId
    ? room.players.find((p) => p.playerId === active.winnerId)
    : undefined;

  useEffect(() => {
    if (!isPassAndPlay || !activeHandoffPlayer || isLiveGame || isMatchOver) {
      setHandoffDelayedReady(true);
      return;
    }
    // Hidden-hand games raise privacy curtain immediately (zero secret leaks);
    // open-board games pause 1800ms so the previous player's move animation plays out!
    if (!isOpenBoardTurnGame) {
      setHandoffDelayedReady(true);
      return;
    }
    setHandoffDelayedReady(false);
    const t = setTimeout(() => setHandoffDelayedReady(true), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPassAndPlay, activeHandoffPlayer?.playerId, isOpenBoardTurnGame, isLiveGame, isMatchOver]);

  // Animated top-right turn transition pill (TURN-BASED GAMES ONLY — never on live games!)
  useEffect(() => {
    if (!isTurnBasedGame || isLiveGame || isMatchOver || !active?.turnOwnerId) {
      setTurnFlashKey(null);
      return;
    }
    setTurnFlashKey(`${active.gameId}:${active.turnOwnerId}`);
  }, [isTurnBasedGame, isLiveGame, isMatchOver, active?.gameId, active?.turnOwnerId]);

  useEffect(() => {
    if (isPassAndPlay && turnOwner && turnOwner.isBot) {
      setHandoffRevealedFor(null);
    }
  }, [isPassAndPlay, turnOwner]);

  useEffect(() => {
    if (logOpen) setSeenLogCount(logEntries.length);
  }, [logOpen, logEntries.length]);

  useEffect(() => {
    if (chatOpen) setSeenChatCount(room.chat.length);
  }, [chatOpen, room.chat.length]);

  // Wait 650ms after reaching victory state before fading/scaling in the centered Verdict Modal
  // so players clearly see the final winning move first!
  useEffect(() => {
    if (!isMatchOver) {
      setVerdictVisible(false);
      setVerdictPeeking(false);
      return;
    }
    setVerdictPeeking(false);
    const t = setTimeout(() => setVerdictVisible(true), 650);
    return () => clearTimeout(t);
  }, [isMatchOver, active?.startedAt]);

  return (
    <div className="min-h-full w-full flex flex-col bg-[#0B0E14] safe-area-pad">
      {/* Compact Top Bar — fits cleanly on 360px mobile portrait with zero title crushing */}
      <header className="relative flex items-center justify-between gap-1.5 px-2 py-2 border-b border-slate-800/80 bg-[#0B0E14]/95 sticky top-0 z-30">
        <div className="flex items-center gap-1 min-w-0 flex-1">
          {isHost ? (
            <button
              type="button"
              onClick={() => {
                playSfx('tap');
                onBackToLobby();
              }}
              title="Back to Lobby"
              className="rounded-xl p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playSfx('tap');
                onLeave();
              }}
              title="Leave Room"
              className="rounded-xl p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
          <span className="text-base shrink-0">{plugin?.icon}</span>
          <span className="text-xs sm:text-sm font-black text-white truncate min-w-0">
            {plugin?.name ?? 'Game'}
          </span>
          {room.tournament?.active && (
            <span className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-200 shrink-0">
              🏆{room.tournament.currentIndex + 1}/{room.tournament.totalGames}
            </span>
          )}
          <TurnTimerBadge />
        </div>

        {/* Right utility bar: full row on sm+, compact [Skip/AFK][SFX][More] on 360px mobile */}
        <div className="flex items-center gap-1 shrink-0">
          {isHost && !isMatchOver && isTurnBasedGame && Boolean(active?.turnOwnerId) && (
            <button
              type="button"
              onClick={() => onForceSkip(false)}
              title="Force skip current turn"
              aria-label="Force skip turn"
              className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-amber-500/60 text-amber-300/90 flex items-center justify-center transition cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          )}

          {isHost && !isMatchOver && hasDisconnectedPlayer && (!isTurnBasedGame || !active?.turnOwnerId) && (
            <button
              type="button"
              onClick={() => onForceSkip(true)}
              title="Auto-act for disconnected AFK player(s)"
              aria-label="Auto-act for disconnected player"
              className="h-7 sm:h-8 px-2 rounded-xl border border-rose-500/60 bg-rose-500/20 text-rose-200 text-[10px] font-black flex items-center gap-1 transition cursor-pointer"
            >
              <UserX className="h-3 w-3" />
              <span>AFK</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            title="Rules"
            aria-label="Open rules"
            className="hidden sm:flex h-8 w-8 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-slate-600 text-slate-300 items-center justify-center transition cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            title="Chat & Quick Pings"
            aria-label="Toggle chat"
            className={`hidden sm:flex relative h-8 w-8 rounded-xl border items-center justify-center transition cursor-pointer ${
              chatOpen
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {hasUnreadChat && (
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            aria-label="Toggle game log"
            title="Game Log"
            className={`hidden sm:flex relative h-8 w-8 rounded-xl border items-center justify-center transition cursor-pointer ${
              logOpen
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            {hasUnreadLog && (
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-cyan-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className={`h-7 w-7 sm:h-8 sm:w-8 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              soundEnabled
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-slate-900/90 text-slate-500 hover:text-slate-200'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleBossKey}
            title="Boss Key (Esc)"
            aria-label="Stealth boss key"
            className="hidden sm:flex h-8 w-8 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-slate-500 text-slate-400 hover:text-slate-100 items-center justify-center transition cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>

          {/* Mobile <640px compact menu popover */}
          <div className="relative sm:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More options"
              className="relative h-7 w-7 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-300 flex items-center justify-center transition cursor-pointer"
            >
              <MoreVertical className="h-3.5 w-3.5" />
              {(hasUnreadChat || hasUnreadLog) && (
                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-cyan-400" />
              )}
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-44 rounded-2xl border border-slate-700 bg-[#0F141D] shadow-2xl p-1.5 z-50 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setRulesOpen(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-slate-400" /> Rules
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setChatOpen(true);
                    }}
                    className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5 text-slate-400" /> Chat
                    </span>
                    {hasUnreadChat && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setLogOpen(true);
                    }}
                    className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <ScrollText className="h-3.5 w-3.5 text-slate-400" /> Match Log
                    </span>
                    {hasUnreadLog && <span className="h-2 w-2 rounded-full bg-cyan-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleBossKey();
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <EyeOff className="h-3.5 w-3.5 text-slate-400" /> Stealth Mode
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Turn Strip + Reaction Bar (turn pill ALWAYS visible on mobile portrait!) */}
      <div className="flex items-center justify-between gap-2 px-3 py-1 border-b border-slate-800/50 bg-slate-950/60">
        {isTurnBasedGame && !isLiveGame && !isMatchOver && turnOwner ? (
          <div
            key={turnFlashKey ?? turnOwner.playerId}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black shrink-0 max-w-[140px] sm:max-w-[200px] animate-pop-in ${
              turnOwner.playerId === myPlayerId ? 'ring-1 ring-white/40' : ''
            }`}
            style={{
              borderColor: `${turnOwner.color}${turnOwner.playerId === myPlayerId ? 'EE' : '88'}`,
              backgroundColor: `${turnOwner.color}${turnOwner.playerId === myPlayerId ? '33' : '1F'}`,
              color: turnOwner.playerId === myPlayerId ? '#FFFFFF' : turnOwner.color,
            }}
          >
            <span className="shrink-0">{turnOwner.emoji}</span>
            <span className="truncate max-w-[110px]">
              {turnOwner.playerId === myPlayerId ? 'YOUR TURN' : `${turnOwner.nickname}'s turn`}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
          >
            {latestEntry?.actorColor && (
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: latestEntry.actorColor }}
              />
            )}
            <span className="text-[11px] text-slate-300 truncate">
              {isLiveGame
                ? latestEntry && latestEntry.tone !== 'neutral'
                  ? latestEntry.text
                  : '● LIVE'
                : latestEntry
                  ? latestEntry.text
                  : 'Match active'}
            </span>
          </button>
        )}

        <div className="flex items-center gap-0.5 shrink-0">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              aria-label={`Send ${emoji} reaction`}
              className="h-6 w-6 rounded-lg hover:bg-slate-800 active:scale-90 text-xs flex items-center justify-center transition cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Fixed-height (32px) Last Move Callout Bar — zero layout shift */}
      <LastActionBar />

      {isSpectator && (
        <div className="px-3 py-1.5 text-center text-[11px] font-semibold bg-amber-500/15 border-b border-amber-400/30 text-amber-200">
          Spectating — you&apos;ll automatically join the next match!
        </div>
      )}

      {/* Simultaneous-input Pass & Play Seat Switcher (non-live games only) */}
      {isPassAndPlay && !isLiveGame && !isMatchOver && !turnOwner && localHumanPlayers.length > 1 && onSelectPassPlayPlayer && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 overflow-x-auto border-b border-slate-800/70 bg-slate-950/80">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold shrink-0 mr-1">
            Device Seat:
          </span>
          {localHumanPlayers.map((p) => {
            const activeSeat = p.playerId === myPlayerId;
            return (
              <button
                key={p.playerId}
                type="button"
                onClick={() => {
                  if (p.playerId !== myPlayerId) {
                    setHandoffRevealedFor(null);
                    onSelectPassPlayPlayer(p.playerId);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border transition shrink-0 cursor-pointer ${
                  activeSeat
                    ? 'text-slate-950 border-white shadow'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
                style={activeSeat ? { backgroundColor: p.color } : undefined}
              >
                <span>{p.emoji}</span>
                <span>{p.nickname}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Game Board (with Pass & Play Privacy Curtain & Final-Move Preview!) */}
      <main className={`flex-1 flex flex-col pt-3 ${isMatchOver ? 'pb-28' : ''}`}>
        {needsHandoff && activeHandoffPlayer ? (
          <div key={`handoff_${activeHandoffPlayer.playerId}`} className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4 animate-pop-in">
            <div
              className="h-20 w-20 rounded-3xl flex items-center justify-center text-4xl border-2"
              style={{
                backgroundColor: `${activeHandoffPlayer.color}22`,
                borderColor: `${activeHandoffPlayer.color}aa`,
                boxShadow: `0 0 32px ${activeHandoffPlayer.color}33`,
              }}
            >
              {activeHandoffPlayer.emoji}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
                Pass Phone Privately
              </div>
              <h3 className="text-2xl font-black text-white">
                {activeHandoffPlayer.nickname}&apos;s Turn
              </h3>
              <p className="text-xs text-slate-400 max-w-xs">
                Make sure others look away before revealing your cards or board.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHandoffRevealedFor(activeHandoffPlayer.playerId)}
              className="rounded-2xl bg-cyan-400 hover:bg-cyan-300 px-8 py-3.5 text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] transition active:scale-[0.98] cursor-pointer"
            >
              Tap to Reveal
            </button>
          </div>
        ) : active && Board ? (
          <GameErrorBoundary
            gameName={plugin?.id}
            resetKey={`${active.gameId}_${active.startedAt}`}
            onBackToLobby={onBackToLobby}
            onRestart={isHost ? onPlayAgain : undefined}
          >
            <MemoBoardSlot
              Board={Board}
              view={active.view}
              myPlayerId={myPlayerId}
              isHost={isHost}
              dispatch={isSpectator || isMatchOver ? NOOP_DISPATCH : onDispatchAction}
              events={active.events}
            />
          </GameErrorBoundary>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Loading match...
          </div>
        )}
      </main>

      {/* Centered Victory / Verdict Modal (delayed 650ms so players see the final winning move first) */}
      {isMatchOver && verdictVisible && !verdictPeeking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 safe-area-pad animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Match verdict"
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 bg-[#0F141D] p-5 shadow-2xl flex flex-col items-center text-center gap-3.5 animate-pop-in max-h-[88vh] overflow-y-auto"
            style={{ borderColor: `${winnerPlayer?.color || '#22D3EE'}BB` }}
          >
            {/* Trophy / Verdict Badge */}
            <div
              className="h-16 w-16 rounded-2xl border-2 flex items-center justify-center text-3xl shrink-0"
              style={{
                borderColor: `${winnerPlayer?.color || '#FBBF24'}AA`,
                backgroundColor: `${winnerPlayer?.color || '#FBBF24'}22`,
              }}
            >
              {winnerPlayer?.emoji || '🏆'}
            </div>

            <div className="space-y-1 min-w-0 w-full">
              <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-200">
                <Trophy className="h-3 w-3" />
                {winnerPlayer ? 'Verdict' : 'Result'}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight break-words">
                {active?.winnerId === myPlayerId
                  ? `${winnerPlayer?.nickname ?? 'You'} Won!`
                  : winnerPlayer
                    ? `${winnerPlayer.nickname} Wins!`
                    : 'Draw!'}
              </h2>
              <p className="text-xs text-slate-300 line-clamp-2 px-1">
                {active?.lastAction
                  ? `${active.lastAction.actorName} ${active.lastAction.verb}`
                  : latestEntry
                    ? latestEntry.text
                    : 'Final match complete.'}
              </p>
            </div>

            {/* Compact final player scores (when present in room view or leaderboard) */}
            {room.players.length > 0 && (() => {
              const rawPlayers = (
                active?.view &&
                typeof active.view === 'object' &&
                Array.isArray((active.view as { players?: unknown[] }).players)
                  ? (active.view as { players: Array<{ id?: string; playerId?: string; score?: number; points?: number }> }).players
                  : []
              );
              const scoreById = new Map<string, number>();
              for (const rp of rawPlayers) {
                const pid = rp.id ?? rp.playerId;
                const val = typeof rp.score === 'number' ? rp.score : typeof rp.points === 'number' ? rp.points : undefined;
                if (pid && val !== undefined) scoreById.set(pid, val);
              }
              if (scoreById.size === 0) return null;
              const sorted = [...room.players]
                .filter((p) => scoreById.has(p.playerId))
                .sort((a, b) => (scoreById.get(b.playerId) ?? 0) - (scoreById.get(a.playerId) ?? 0))
                .slice(0, 4);
              return (
                <div className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 p-2 space-y-1">
                  {sorted.map((p, idx) => (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between px-2 py-1 rounded-xl text-xs"
                    >
                      <span className="flex items-center gap-1.5 min-w-0 font-bold" style={{ color: p.color }}>
                        <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
                        <span>{p.emoji}</span>
                        <span className="truncate">{p.nickname}</span>
                      </span>
                      <span className="font-mono font-black text-white tabular-nums shrink-0">
                        {scoreById.get(p.playerId)}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Primary Action Buttons */}
            <div className="w-full flex flex-col gap-2 pt-0.5">
              {isHost && room.tournament?.active && !room.tournament.championId && onNextTournamentGame ? (
                <button
                  type="button"
                  onClick={onNextTournamentGame}
                  className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 py-3 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
                >
                  Next Game ({room.tournament.currentIndex + 2}/{room.tournament.totalGames}) →
                </button>
              ) : (
                isHost && onPlayAgain && (
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    className="w-full flex items-center justify-center gap-1.5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Play Again
                  </button>
                )
              )}

              {isHost && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onBackToLobby}
                    className="rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-black text-white transition cursor-pointer"
                  >
                    Pick Another Game
                  </button>
                  <button
                    type="button"
                    onClick={onBackToLobby}
                    className="rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-bold text-slate-200 transition cursor-pointer"
                  >
                    Lobby
                  </button>
                </div>
              )}

              {!isHost && (
                <div className="text-[11px] font-semibold text-slate-400 py-1">
                  Waiting for host to start the next match…
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => setVerdictPeeking(true)}
                  className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 underline underline-offset-2 cursor-pointer"
                >
                  Peek Board
                </button>
                {onShowResults && (
                  <button
                    type="button"
                    onClick={onShowResults}
                    className="text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Full Results
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Re-openable pill when peeking at the final board */}
      {isMatchOver && verdictVisible && verdictPeeking && (
        <div className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 pointer-events-none safe-area-pad">
          <button
            type="button"
            onClick={() => setVerdictPeeking(false)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 bg-[#0F141D] px-4 py-2 text-xs font-black text-white shadow-2xl transition active:scale-95 cursor-pointer"
            style={{ borderColor: `${winnerPlayer?.color || '#22D3EE'}BB` }}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            <span>{winnerPlayer ? `${winnerPlayer.nickname} Wins` : 'Draw'}</span>
            <span className="text-cyan-300">— Verdict</span>
          </button>
        </div>
      )}

      <GameLogDrawer
        open={logOpen}
        entries={logEntries}
        roomCode={room.roomCode}
        serverIp={serverIp}
        gameId={active?.gameId}
        onClose={() => setLogOpen(false)}
      />
      <ChatDrawer
        open={chatOpen}
        messages={room.chat}
        myPlayerId={myPlayerId}
        onSend={onSendChat}
        onClose={() => setChatOpen(false)}
      />
      <RulesModal open={rulesOpen} plugin={plugin} onClose={() => setRulesOpen(false)} />
      <ReactionOverlay reactions={reactions} />
    </div>
  );
};
