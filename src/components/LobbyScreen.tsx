import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  Dices,
  Eye,
  HelpCircle,
  LogOut,
  Play,
  QrCode,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  Timer,
  Trophy,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { GAME_PLUGINS, getGamePlugin } from '../games/registry';
import type {
  BotDifficulty,
  GameCategory,
  PlayStyle,
  RoomPublicView,
  ServerInfo,
  TurnTimerOption,
} from '../types/protocol';
import { QrCodeCard } from './QrCodeCard';
import { RulesModal } from './RulesModal';

interface LobbyScreenProps {
  room: RoomPublicView;
  myPlayerId: string;
  isHost: boolean;
  isSolo: boolean;
  isPassAndPlay: boolean;
  favorites: string[];
  recents: string[];
  serverInfo: ServerInfo | null;
  keepScreenOn: boolean;
  onToggleKeepScreenOn: () => void;
  onSelectGame: (gameId: string) => void;
  onToggleFavorite: (gameId: string) => void;
  onUpdateConfig: (gameId: string, config: unknown) => void;
  onSetTurnTimer: (seconds: TurnTimerOption) => void;
  onSetBotDifficulty: (difficulty: BotDifficulty) => void;
  onAddBot: () => void;
  onFillBots: () => void;
  onFillBotsAndStart: () => void;
  onStartTournament: (gameIds: string[]) => void;
  onRemoveBot: (botId: string) => void;
  onAddLocalPlayer: () => void;
  onRemoveLocalPlayer: (id: string) => void;
  onKickPlayer: (playerId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

type CategoryTab = 'all' | 'favs' | 'recent' | GameCategory;

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favs', label: '★ Favourites' },
  { id: 'recent', label: 'Recent' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'cards', label: 'Cards' },
  { id: 'grid', label: 'Grid' },
  { id: 'board', label: 'Board' },
  { id: 'physics', label: 'Physics' },
  { id: 'party', label: 'Party' },
  { id: 'simultaneous', label: 'Quick' },
];

const CATEGORY_BADGE_STYLE: Record<GameCategory, { bg: string; text: string; label: string }> = {
  arcade: { bg: 'bg-sky-500/15', text: 'text-sky-300', label: 'Arcade' },
  cards: { bg: 'bg-indigo-500/15', text: 'text-indigo-300', label: 'Cards' },
  grid: { bg: 'bg-cyan-500/15', text: 'text-cyan-300', label: 'Grid' },
  board: { bg: 'bg-amber-500/15', text: 'text-amber-300', label: 'Board' },
  physics: { bg: 'bg-emerald-500/15', text: 'text-emerald-300', label: 'Physics' },
  party: { bg: 'bg-rose-500/15', text: 'text-rose-300', label: 'Party' },
  simultaneous: { bg: 'bg-violet-500/15', text: 'text-violet-300', label: 'Quick' },
};

const TIMER_OPTIONS: TurnTimerOption[] = [0, 15, 25, 40];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  myPlayerId,
  isHost,
  isSolo,
  isPassAndPlay,
  favorites,
  recents,
  serverInfo,
  keepScreenOn,
  onToggleKeepScreenOn,
  onSelectGame,
  onToggleFavorite,
  onUpdateConfig,
  onSetTurnTimer,
  onSetBotDifficulty,
  onAddBot,
  onFillBots,
  onFillBotsAndStart,
  onStartTournament,
  onRemoveBot,
  onAddLocalPlayer,
  onRemoveLocalPlayer,
  onKickPlayer,
  onStartGame,
  onLeave,
}) => {
  const [selectedIp, setSelectedIp] = useState<string>(serverInfo?.primaryIp || '127.0.0.1');
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [styleFilter, setStyleFilter] = useState<'all' | PlayStyle>('all');
  const [botOnlyFilter, setBotOnlyFilter] = useState<boolean>(false);
  const [twoVTwoFilter, setTwoVTwoFilter] = useState<boolean>(false);
  const [passPlayFilter, setPassPlayFilter] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesPluginId, setRulesPluginId] = useState<string | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [mobileSetupOpen, setMobileSetupOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [tournamentSize, setTournamentSize] = useState<3 | 5 | 7>(5);
  const [tournamentQueue, setTournamentQueue] = useState<string[]>([]);

  useEffect(() => {
    if (serverInfo?.primaryIp) {
      setSelectedIp((prev) =>
        serverInfo.ips.includes(prev) ? prev : serverInfo.primaryIp
      );
    }
  }, [serverInfo]);

  const selectedPlugin = getGamePlugin(room.selectedGameId) || GAME_PLUGINS[0];
  const SettingsComp = selectedPlugin?.renderSettings;
  const canStart =
    isHost &&
    selectedPlugin &&
    room.players.length >= selectedPlugin.minPlayers &&
    room.players.length <= selectedPlugin.maxPlayers;

  const missingBotsCount = selectedPlugin
    ? Math.max(0, selectedPlugin.minPlayers - room.players.length)
    : 0;

  const toggleInTournament = (gameId: string) => {
    setTournamentQueue((prev) => {
      if (prev.includes(gameId)) return prev.filter((id) => id !== gameId);
      if (prev.length >= tournamentSize) return prev;
      return [...prev, gameId];
    });
  };

  const autoFillTournament = () => {
    const pool = GAME_PLUGINS.filter(
      (p) =>
        p.minPlayers <= room.players.length &&
        p.maxPlayers >= room.players.length &&
        Boolean(p.getBotAction || p.getBotMove || p.getAutoMove || !isSolo)
    );
    const source = pool.length >= 2 ? pool : GAME_PLUGINS;
    const shuffled = [...source].sort(() => Math.random() - 0.5).map((p) => p.id);
    setTournamentQueue(shuffled.slice(0, tournamentSize));
  };

  const filteredPlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_PLUGINS.filter((p) => {
      const catOk =
        categoryTab === 'all'
          ? true
          : categoryTab === 'favs'
            ? favorites.includes(p.id)
            : categoryTab === 'recent'
              ? recents.includes(p.id)
              : p.category === categoryTab;
      const styleOk =
        styleFilter === 'all' ||
        p.playStyle === styleFilter ||
        p.playStyle === 'both';
      const botOk = !botOnlyFilter || Boolean(p.getBotAction || p.getBotMove || p.getAutoMove);
      const twoOk = !twoVTwoFilter || Boolean(p.supports2v2);
      const ppOk = !passPlayFilter || p.passAndPlayReady !== false;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && styleOk && botOk && twoOk && ppOk && searchOk;
    });
  }, [
    categoryTab,
    styleFilter,
    botOnlyFilter,
    twoVTwoFilter,
    passPlayFilter,
    favorites,
    recents,
    searchQuery,
  ]);

  const activeSecondaryCount =
    (styleFilter !== 'all' ? 1 : 0) +
    (botOnlyFilter ? 1 : 0) +
    (twoVTwoFilter ? 1 : 0) +
    (passPlayFilter ? 1 : 0);

  const handleRandomGame = () => {
    const pool = filteredPlugins.length > 0 ? filteredPlugins : GAME_PLUGINS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) onSelectGame(pick.id);
  };

  const modeLabel = isPassAndPlay ? 'Pass & Play' : isSolo ? 'Solo vs Bots' : 'LAN Room';
  const topLeaderId = room.leaderboard[0]?.wins > 0 ? room.leaderboard[0].playerId : null;

  /* Reusable Room Details Cards (used in Desktop Left Rail & Mobile Collapsible Drawer) */
  const renderPlayersCard = () => (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Users className="h-3.5 w-3.5 text-cyan-300" />
          <span>Players</span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {room.players.length}/{selectedPlugin?.maxPlayers ?? 8}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {isPassAndPlay && room.players.length < (selectedPlugin?.maxPlayers ?? 8) && (
            <button
              type="button"
              onClick={onAddLocalPlayer}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1A2233] border border-white/[0.1] hover:border-white/[0.2] px-2 py-1 text-[11px] font-medium text-amber-200 transition cursor-pointer"
            >
              <UserPlus className="h-3 w-3" />
              Player
            </button>
          )}
          {isHost && missingBotsCount > 0 && (
            <button
              type="button"
              onClick={onFillBots}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1A2233] border border-white/[0.1] hover:border-white/[0.2] px-2 py-1 text-[11px] font-medium text-violet-200 transition cursor-pointer"
            >
              <Bot className="h-3 w-3" />
              Fill
            </button>
          )}
          {isHost && room.players.length < (selectedPlugin?.maxPlayers ?? 8) && (
            <button
              type="button"
              onClick={onAddBot}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1A2233] border border-white/[0.1] hover:border-white/[0.2] px-2 py-1 text-[11px] font-medium text-cyan-200 transition cursor-pointer"
            >
              <Bot className="h-3 w-3" />
              + Bot
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        {room.players.map((p) => {
          const isLeader = topLeaderId === p.playerId;
          return (
            <div
              key={p.playerId}
              className="flex items-center justify-between rounded-xl bg-[#0B0F19] border border-white/[0.06] px-2.5 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center text-base shrink-0"
                  style={{
                    backgroundColor: `${p.color}22`,
                    boxShadow: `0 0 0 1.5px ${p.color}AA`,
                  }}
                >
                  {p.emoji}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {p.nickname}
                    </span>
                    {p.playerId === myPlayerId && (
                      <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300">
                        You
                      </span>
                    )}
                    {isLeader && <Crown className="h-3 w-3 text-amber-400 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        p.isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {p.isBot
                        ? 'Bot'
                        : p.isLocal
                          ? 'Local'
                          : p.isHost
                            ? 'Host'
                            : p.isConnected
                              ? 'Online'
                              : 'Reconnecting'}
                    </span>
                  </div>
                </div>
              </div>
              {isHost && !p.isHost && (
                <button
                  type="button"
                  onClick={() =>
                    p.isBot
                      ? onRemoveBot(p.playerId)
                      : p.isLocal
                        ? onRemoveLocalPlayer(p.playerId)
                        : onKickPlayer(p.playerId)
                  }
                  aria-label={`Remove ${p.nickname}`}
                  className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <UserX className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {room.spectators.length > 0 && (
        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
          <Eye className="h-3 w-3 text-slate-500" />
          <span>Spectating:</span>
          {room.spectators.map((s) => (
            <span key={s.playerId} className="rounded-full bg-[#1A2233] px-2 py-0.5 text-slate-300">
              {s.emoji} {s.nickname}
            </span>
          ))}
        </div>
      )}

      {!isSolo && !isPassAndPlay && isHost && serverInfo && (
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="w-full flex items-center justify-between rounded-xl bg-cyan-500/10 border border-cyan-400/25 hover:bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <QrCode className="h-4 w-4" />
            Show Join QR ({selectedIp}:{serverInfo.httpPort})
          </span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  const renderMatchSetupCard = () => (
    <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-3.5 space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          <Timer className="h-3.5 w-3.5 text-cyan-300" />
          Turn Timer
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#0B0F19] p-1 border border-white/[0.06]">
          {TIMER_OPTIONS.map((sec) => {
            const active = room.turnTimerSeconds === sec;
            return (
              <button
                key={sec}
                type="button"
                disabled={!isHost}
                onClick={() => onSetTurnTimer(sec)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#1D273B] text-cyan-200 ring-1 ring-cyan-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          <Bot className="h-3.5 w-3.5 text-violet-300" />
          Bot Pace
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0B0F19] p-1 border border-white/[0.06]">
          {(['chill', 'normal', 'smart'] as BotDifficulty[]).map((diff) => {
            const active = room.botDifficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                disabled={!isHost}
                onClick={() => onSetBotDifficulty(diff)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold capitalize transition ${
                  active
                    ? 'bg-[#1D273B] text-violet-200 ring-1 ring-violet-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {diff}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderPartyCupCard = () =>
    isHost ? (
      <button
        type="button"
        onClick={() => setTournamentOpen(true)}
        className="w-full rounded-2xl bg-[#141720] border border-amber-400/25 hover:border-amber-400/45 p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-amber-200">Party Cup</div>
            <div className="text-[11px] text-slate-400 truncate">3 / 5 / 7 Rounds · +3/+2/+1</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-300 shrink-0">
          Launch
          <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </button>
    ) : null;

  const renderLaunchButton = (compact = false) => {
    if (!isHost) {
      return (
        <div className="w-full rounded-xl bg-[#111622] border border-white/[0.08] py-2.5 text-center text-xs font-medium text-slate-400">
          Waiting for host…
        </div>
      );
    }
    if (missingBotsCount > 0) {
      return (
        <button
          type="button"
          onClick={onFillBotsAndStart}
          className={`flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 text-slate-950 font-semibold transition active:scale-[0.98] cursor-pointer ${
            compact ? 'px-4 py-2.5 text-xs shrink-0' : 'w-full py-3.5 text-sm'
          }`}
        >
          <Play className="h-4 w-4 fill-current shrink-0" />
          <span className="truncate">
            {compact ? `Fill +${missingBotsCount} & Start` : `Fill ${missingBotsCount} Bot(s) & Start`}
          </span>
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled={!canStart}
        onClick={onStartGame}
        className={`flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 disabled:opacity-40 text-slate-950 font-semibold transition active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed ${
          compact ? 'px-4 py-2.5 text-xs shrink-0' : 'w-full py-3.5 text-sm'
        }`}
      >
        <Play className="h-4 w-4 fill-current shrink-0" />
        <span className="truncate">{compact ? 'Start' : `Start ${selectedPlugin?.name ?? 'Game'}`}</span>
      </button>
    );
  };

  return (
    <div className="ambient-obsidian min-h-full w-full safe-area-pad">
      <div className="w-full max-w-6xl mx-auto px-4 lg:px-6 pt-4 pb-28 lg:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 lg:gap-6 items-start">
          {/* ─── LEFT STICKY RAIL (Desktop) / COMPACT SUMMARY (Mobile) ─── */}
          <aside className="lg:sticky lg:top-6 space-y-3">
            {/* Room Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-lg font-bold tracking-tight text-white truncate">
                  Room Lobby
                </h2>
                <span className="rounded-full bg-[#111622] border border-white/[0.08] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-cyan-300 shrink-0">
                  #{room.roomCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isHost && (
                  <button
                    type="button"
                    onClick={onToggleKeepScreenOn}
                    title={keepScreenOn ? 'Keep Screen On (Active)' : 'Allow Screen Sleep'}
                    aria-label="Toggle keep screen on"
                    className={`h-9 w-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                      keepScreenOn
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-[#111622] border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeave}
                  title={isHost ? 'Close Room' : 'Leave Room'}
                  aria-label={isHost ? 'Close room' : 'Leave room'}
                  className="h-9 px-2.5 rounded-xl bg-[#111622] border border-white/[0.08] hover:border-rose-400/40 hover:text-rose-300 text-slate-300 inline-flex items-center gap-1.5 text-xs font-medium transition cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{isHost ? 'Close' : 'Leave'}</span>
                </button>
              </div>
            </div>

            {/* Mobile Collapsible Room Summary Bar (< 1024px) */}
            <div className="lg:hidden rounded-2xl bg-[#111622] border border-white/[0.08] p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-[11px] font-medium text-slate-200">
                <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-slate-300 shrink-0">
                  {modeLabel}
                </span>
                <span className="truncate">
                  👥 {room.players.length} · ⏱ {room.turnTimerSeconds === 0 ? 'Off' : `${room.turnTimerSeconds}s`} · 🤖 {room.botDifficulty}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {isHost && room.players.length < (selectedPlugin?.maxPlayers ?? 8) && (
                  <button
                    type="button"
                    onClick={onAddBot}
                    className="rounded-lg bg-[#1A2233] border border-white/[0.1] px-2 py-1 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                  >
                    + Bot
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileSetupOpen((v) => !v)}
                  className="inline-flex items-center gap-0.5 rounded-lg bg-[#1A2233] border border-white/[0.1] px-2 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  Setup
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${mobileSetupOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Expandable Mobile Setup Content */}
            {mobileSetupOpen && (
              <div className="lg:hidden space-y-3 animate-fade-in">
                {renderPlayersCard()}
                {renderMatchSetupCard()}
                {renderPartyCupCard()}
              </div>
            )}

            {/* Always-Visible Desktop Left Rail Cards (≥ 1024px) */}
            <div className="hidden lg:block space-y-3">
              {renderPlayersCard()}
              {renderMatchSetupCard()}
              {renderPartyCupCard()}

              {/* Selected Game & Primary Launch Card */}
              {selectedPlugin && (
                <div className="rounded-2xl bg-[#111622] border border-white/[0.1] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-11 w-11 rounded-xl flex items-center justify-center text-2xl shrink-0 ${
                          CATEGORY_BADGE_STYLE[selectedPlugin.category].bg
                        }`}
                      >
                        {selectedPlugin.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {selectedPlugin.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {selectedPlugin.minPlayers}–{selectedPlugin.maxPlayers} players · ~
                          {selectedPlugin.avgMinutes ?? 3}m
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRulesPluginId(selectedPlugin.id);
                        setRulesOpen(true);
                      }}
                      aria-label="Game rules"
                      className="h-8 w-8 rounded-lg bg-[#1A2233] border border-white/[0.08] hover:border-white/[0.18] text-slate-300 flex items-center justify-center shrink-0 cursor-pointer transition"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </div>

                  {SettingsComp && (
                    <div className="pt-2.5 border-t border-white/[0.07]">
                      <SettingsComp
                        config={room.gameConfig ?? selectedPlugin.defaultConfig}
                        onChange={(next) => onUpdateConfig(selectedPlugin.id, next)}
                        disabled={!isHost}
                      />
                    </div>
                  )}

                  {renderLaunchButton(false)}
                </div>
              )}
            </div>
          </aside>

          {/* ─── RIGHT MAIN STAGE: FULL-HEIGHT GAME LIBRARY (NO INNER SCROLL BOX!) ─── */}
          <main className="space-y-3.5 min-w-0">
            {/* Compact Header Count */}
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">
                  Game Library{' '}
                  <span className="text-slate-500 font-normal tabular-nums">
                    ({filteredPlugins.length})
                  </span>
                </h3>
              </div>
              {room.leaderboard.length > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#111622] border border-white/[0.08] px-2.5 py-1 text-[11px] text-amber-200">
                  <Crown className="h-3 w-3 text-amber-400" />
                  <span className="truncate max-w-[120px]">{room.leaderboard[0].nickname}</span>
                  <span className="font-mono font-semibold text-white">{room.leaderboard[0].wins}W</span>
                </div>
              )}
            </div>

            {/* Single-Row Search + Random + Filters Toggle */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${GAME_PLUGINS.length} games...`}
                    className="w-full h-10 rounded-xl bg-[#111622] border border-white/[0.08] focus:border-cyan-400/60 focus:outline-none pl-9 pr-8 text-xs text-white placeholder:text-slate-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={handleRandomGame}
                    title="Pick a random game"
                    aria-label="Pick random game"
                    className="h-10 w-10 rounded-xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.18] hover:bg-[#161C2C] text-amber-300 flex items-center justify-center shrink-0 transition cursor-pointer"
                  >
                    <Dices className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className={`h-10 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium shrink-0 transition cursor-pointer ${
                    filtersOpen || activeSecondaryCount > 0
                      ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                      : 'bg-[#111622] border-white/[0.08] hover:border-white/[0.18] text-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Filters</span>
                  {activeSecondaryCount > 0 && (
                    <span className="rounded-full bg-cyan-400 text-slate-950 font-bold text-[10px] px-1.5 leading-4">
                      {activeSecondaryCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Collapsible Secondary Filters Drawer */}
              {filtersOpen && (
                <div className="rounded-2xl bg-[#111622] border border-white/[0.08] p-2.5 flex flex-wrap gap-1.5 animate-fade-in">
                  {(['all', 'silent', 'hangout'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStyleFilter(st)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium border transition cursor-pointer ${
                        styleFilter === st
                          ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                          : 'bg-[#0B0F19] border-white/[0.07] text-slate-400 hover:text-white'
                      }`}
                    >
                      {st === 'all' ? 'All Styles' : st === 'silent' ? 'Silent Desk' : 'Hangout'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setBotOnlyFilter((v) => !v)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium border transition cursor-pointer ${
                      botOnlyFilter
                        ? 'bg-violet-500/15 border-violet-400/40 text-violet-200'
                        : 'bg-[#0B0F19] border-white/[0.07] text-slate-400 hover:text-white'
                    }`}
                  >
                    Bot Ready
                  </button>
                  <button
                    type="button"
                    onClick={() => setTwoVTwoFilter((v) => !v)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium border transition cursor-pointer ${
                      twoVTwoFilter
                        ? 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200'
                        : 'bg-[#0B0F19] border-white/[0.07] text-slate-400 hover:text-white'
                    }`}
                  >
                    2v2
                  </button>
                  <button
                    type="button"
                    onClick={() => setPassPlayFilter((v) => !v)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium border transition cursor-pointer ${
                      passPlayFilter
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                        : 'bg-[#0B0F19] border-white/[0.07] text-slate-400 hover:text-white'
                    }`}
                  >
                    Pass &amp; Play
                  </button>
                </div>
              )}

              {/* Single Clean Horizontal-Scroll Category Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORY_TABS.map((tab) => {
                  const active = categoryTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryTab(tab.id)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950 border-white font-semibold'
                          : 'bg-[#111622] border-white/[0.08] text-slate-400 hover:text-white hover:border-white/[0.16]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Play Store–Style Game Cards (full natural height, ZERO nested scroll box!) */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredPlugins.map((plugin) => {
                const active = plugin.id === room.selectedGameId;
                const isFav = favorites.includes(plugin.id);
                const catStyle = CATEGORY_BADGE_STYLE[plugin.category];
                const avgMin =
                  plugin.avgMinutes ??
                  (plugin.category === 'arcade' ? 1 : plugin.category === 'simultaneous' ? 2 : 4);

                return (
                  <div
                    key={plugin.id}
                    onClick={() => isHost && onSelectGame(plugin.id)}
                    role={isHost ? 'button' : undefined}
                    tabIndex={isHost ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (isHost && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectGame(plugin.id);
                      }
                    }}
                    className={`library-card-perf relative rounded-2xl p-3.5 text-left transition ${
                      active
                        ? 'ring-2 ring-cyan-400 bg-cyan-500/[0.08] border border-transparent'
                        : 'bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C]'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-10 w-10 rounded-xl flex items-center justify-center text-xl shrink-0 ${catStyle.bg}`}
                      >
                        {plugin.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <h4 className="text-[15px] font-semibold text-white truncate leading-snug">
                            {plugin.name}
                          </h4>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {tournamentOpen && isHost && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleInTournament(plugin.id);
                                }}
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border cursor-pointer ${
                                  tournamentQueue.includes(plugin.id)
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[#0B0F19] text-amber-300 border-white/[0.12]'
                                }`}
                              >
                                {tournamentQueue.includes(plugin.id)
                                  ? `#${tournamentQueue.indexOf(plugin.id) + 1}`
                                  : '+'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFavorite(plugin.id);
                              }}
                              aria-label={isFav ? `Unfavorite ${plugin.name}` : `Favorite ${plugin.name}`}
                              className="p-1 rounded-lg hover:bg-white/[0.06] transition cursor-pointer"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  isFav ? 'fill-amber-300 text-amber-300' : 'text-slate-600 hover:text-slate-300'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {plugin.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/[0.05] text-[11px]">
                      <div className="flex items-center gap-2 text-slate-400 tabular-nums">
                        <span>
                          {plugin.minPlayers}–{plugin.maxPlayers}p · ~{avgMin}m
                        </span>
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${catStyle.bg} ${catStyle.text}`}>
                          {catStyle.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRulesPluginId(plugin.id);
                            setRulesOpen(true);
                          }}
                          aria-label={`Rules for ${plugin.name}`}
                          className="p-0.5 text-slate-500 hover:text-cyan-300 transition cursor-pointer"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                        {active && (
                          <span className="h-4 w-4 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredPlugins.length === 0 && (
                <div className="col-span-full rounded-2xl bg-[#111622] border border-white/[0.08] py-12 text-center space-y-2">
                  <div className="text-sm font-semibold text-slate-200">No matching games</div>
                  <p className="text-xs text-slate-500">Try clearing your search or switching category.</p>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* ─── STICKY BOTTOM LAUNCH DOCK (Mobile < 1024px) ─── */}
      {selectedPlugin && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0B0F19]/95 border-t border-white/[0.1] px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-xl shrink-0">{selectedPlugin.icon}</span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {selectedPlugin.name}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {SettingsComp && (
                    <button
                      type="button"
                      onClick={() => setOptionsOpen(true)}
                      className="text-[10px] font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      ⚙ Options
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRulesPluginId(selectedPlugin.id);
                      setRulesOpen(true);
                    }}
                    className="text-[10px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Rules ?
                  </button>
                </div>
              </div>
            </div>
            {renderLaunchButton(true)}
          </div>
        </div>
      )}

      {/* Mobile Game Options Bottom Sheet */}
      {optionsOpen && SettingsComp && selectedPlugin && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-fade-in"
          onClick={() => setOptionsOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl bg-[#0F1420] border border-white/[0.1] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">{selectedPlugin.icon}</span>
                <h3 className="text-sm font-bold text-white">{selectedPlugin.name} Options</h3>
              </div>
              <button
                type="button"
                onClick={() => setOptionsOpen(false)}
                className="h-8 w-8 rounded-lg bg-[#161D2D] border border-white/[0.08] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SettingsComp
              config={room.gameConfig ?? selectedPlugin.defaultConfig}
              onChange={(next) => onUpdateConfig(selectedPlugin.id, next)}
              disabled={!isHost}
            />
            <button
              type="button"
              onClick={() => setOptionsOpen(false)}
              className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 py-2.5 text-sm font-semibold text-slate-950 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Join QR Modal */}
      {qrOpen && isHost && serverInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 animate-fade-in"
          onClick={() => setQrOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm space-y-2.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="h-9 w-9 rounded-xl bg-[#111622] border border-white/[0.12] text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <QrCodeCard
              ips={serverInfo.ips}
              httpPort={serverInfo.httpPort}
              selectedIp={selectedIp}
              onSelectIp={setSelectedIp}
            />
            <div className="rounded-2xl bg-[#111622] border border-white/[0.08] px-3.5 py-2.5 text-[11px] text-slate-400 text-center">
              If office Wi-Fi isolates phones, turn on <strong className="text-slate-200">Mobile Hotspot</strong> (Mobile Data OFF).
            </div>
          </div>
        </div>
      )}

      {/* Party Cup Builder Modal */}
      {tournamentOpen && isHost && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 animate-fade-in"
          onClick={() => setTournamentOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-[440px] rounded-t-3xl sm:rounded-3xl bg-[#0F1420] border border-amber-400/25 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <Trophy className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Party Cup</h3>
                  <p className="text-[11px] text-slate-400">Scored +3 / +2 / +1 per round</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTournamentOpen(false)}
                className="h-8 w-8 rounded-lg bg-[#161D2D] border border-white/[0.08] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1 rounded-xl bg-[#0B0F19] p-1 border border-white/[0.07]">
                {([3, 5, 7] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setTournamentSize(sz);
                      setTournamentQueue((q) => q.slice(0, sz));
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      tournamentSize === sz
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sz}R
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={autoFillTournament}
                className="rounded-xl bg-[#1A2233] border border-white/[0.1] hover:border-white/[0.2] px-3 py-1.5 text-xs font-medium text-cyan-200 cursor-pointer"
              >
                🎲 Auto-Pick {tournamentSize}
              </button>
            </div>

            <div className="text-[11px] text-slate-400">
              Queued <strong className="text-white">{tournamentQueue.length}/{tournamentSize}</strong> — close to tap <strong className="text-amber-300">+</strong> on cards, or Auto-Pick!
            </div>

            {tournamentQueue.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tournamentQueue.map((id, i) => {
                  const pl = getGamePlugin(id);
                  return (
                    <button
                      key={`${id}_${i}`}
                      type="button"
                      onClick={() => toggleInTournament(id)}
                      className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-100 cursor-pointer"
                    >
                      {i + 1}. {pl?.icon} {pl?.name} ×
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={tournamentQueue.length < 2}
              onClick={() => {
                setTournamentOpen(false);
                onStartTournament(tournamentQueue);
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 disabled:opacity-40 py-3 text-sm font-semibold text-slate-950 cursor-pointer disabled:cursor-not-allowed transition"
            >
              Start Party Cup ({tournamentQueue.length} Rounds)
            </button>
          </div>
        </div>
      )}

      <RulesModal
        open={rulesOpen}
        plugin={rulesPluginId ? getGamePlugin(rulesPluginId) || selectedPlugin : selectedPlugin}
        onClose={() => {
          setRulesOpen(false);
          setRulesPluginId(null);
        }}
      />
    </div>
  );
};
