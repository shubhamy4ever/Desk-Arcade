import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Crown,
  Dices,
  Eye,
  HelpCircle,
  Info,
  LogOut,
  Play,
  Search,
  Smartphone,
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
  TurnTimerOption,
} from '../types/protocol';
import type { ServerInfo } from '../types/protocol';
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

const CATEGORY_PILLS: Array<{ id: 'all' | GameCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'grid', label: 'Grid' },
  { id: 'cards', label: 'Cards' },
  { id: 'simultaneous', label: 'Quick' },
  { id: 'board', label: 'Board' },
  { id: 'physics', label: 'Physics' },
  { id: 'party', label: 'Party' },
];

const STYLE_PILLS: Array<{ id: 'all' | PlayStyle; label: string }> = [
  { id: 'all', label: 'All Styles' },
  { id: 'silent', label: 'Silent Desk' },
  { id: 'hangout', label: 'Hangout / Party' },
];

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
  const [categoryFilter, setCategoryFilter] = useState<'all' | GameCategory>('all');
  const [styleFilter, setStyleFilter] = useState<'all' | PlayStyle>('all');
  const [botOnlyFilter, setBotOnlyFilter] = useState<boolean>(isSolo && !isPassAndPlay);
  const [favOnlyFilter, setFavOnlyFilter] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesPluginId, setRulesPluginId] = useState<string | null>(null);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [tournamentSize, setTournamentSize] = useState<3 | 5 | 7>(5);
  const [tournamentQueue, setTournamentQueue] = useState<string[]>([]);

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
        Boolean(p.getBotMove || p.getAutoMove || !isSolo)
    );
    const source = pool.length >= 2 ? pool : GAME_PLUGINS;
    const shuffled = [...source].sort(() => Math.random() - 0.5).map((p) => p.id);
    setTournamentQueue(shuffled.slice(0, tournamentSize));
  };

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

  const filteredPlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_PLUGINS.filter((p) => {
      const catOk = categoryFilter === 'all' || p.category === categoryFilter;
      const styleOk =
        styleFilter === 'all' ||
        p.playStyle === styleFilter ||
        p.playStyle === 'both';
      const botOk = !botOnlyFilter || Boolean(p.getBotMove || p.getAutoMove);
      const favOk = !favOnlyFilter || favorites.includes(p.id);
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && styleOk && botOk && favOk && searchOk;
    });
  }, [categoryFilter, styleFilter, botOnlyFilter, favOnlyFilter, favorites, searchQuery]);

  const recentPlugins = useMemo(
    () => recents.map((id) => getGamePlugin(id)).filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [recents]
  );

  const handleRandomGame = () => {
    const pool = filteredPlugins.length > 0 ? filteredPlugins : GAME_PLUGINS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) onSelectGame(pick.id);
  };

  const topLeaderId = room.leaderboard[0]?.wins > 0 ? room.leaderboard[0].playerId : null;

  return (
    <div className="min-h-full w-full flex flex-col max-w-2xl mx-auto px-4 py-4 gap-4 safe-area-pad">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-white">Room Lobby</h2>
            <span className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs font-mono font-bold text-cyan-300">
              #{room.roomCode}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {isPassAndPlay
              ? 'Pass & Play — sharing 1 phone with privacy handoff'
              : isSolo
                ? 'Solo mode — playing locally vs AI bots (no server needed)'
                : isHost
                  ? serverInfo?.mode === 'android-native'
                    ? 'Embedded Android LAN server active'
                    : 'Desktop dev-relay active'
                  : 'Connected to host — waiting for match start'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {isHost && (
            <button
              type="button"
              onClick={onToggleKeepScreenOn}
              title="Keep Screen On"
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                keepScreenOn
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{keepScreenOn ? 'Awake' : 'Sleep'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {isHost ? 'Stop' : 'Leave'}
          </button>
        </div>
      </div>

      {/* Host QR Code + LAN Tip (or Solo / Pass-and-Play Banner) */}
      {isPassAndPlay ? (
        <div className="rounded-3xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-xs text-amber-100">
          <Smartphone className="h-6 w-6 text-amber-300 shrink-0" />
          <div>
            <div className="font-bold">Pass &amp; Play Mode Active</div>
            <div className="text-[11px] text-amber-200/80">
              Add friends below with <strong>+ Player</strong> (or mix with <strong>+ Bot</strong>). A privacy curtain hides secret hands between turns!
            </div>
          </div>
        </div>
      ) : isSolo ? (
        <div className="rounded-3xl border border-violet-500/35 bg-violet-500/10 px-4 py-3 flex items-center gap-3 text-xs text-violet-100">
          <Bot className="h-6 w-6 text-violet-300 shrink-0" />
          <div>
            <div className="font-bold">Solo / Bot Mode Active</div>
            <div className="text-[11px] text-violet-200/80">
              Pick any 🤖 Bot-ready game below, tune Bot Difficulty, add or remove bots, and press Start.
            </div>
          </div>
        </div>
      ) : (
        isHost &&
        serverInfo && (
          <div className="space-y-2">
            <QrCodeCard
              ips={serverInfo.ips}
              httpPort={serverInfo.httpPort}
              selectedIp={selectedIp}
              onSelectIp={setSelectedIp}
            />
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-slate-400">
              <Info className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Office Wi-Fi blocking phones? Turn on your <strong className="text-slate-200">Mobile Hotspot (with Mobile Data OFF)</strong> so guests connect directly. On aggressive OEM Android skins, disable battery optimisation for Desk Arcade while hosting.
              </span>
            </div>
          </div>
        )
      )}

      {/* Connected Players & Bots */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Users className="h-4 w-4 text-cyan-400" />
            Players ({room.players.length}/{selectedPlugin?.maxPlayers ?? 8})
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {isPassAndPlay && room.players.length < (selectedPlugin?.maxPlayers ?? 8) && (
              <button
                type="button"
                onClick={onAddLocalPlayer}
                className="flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-1 text-[11px] font-bold text-amber-200 transition cursor-pointer"
              >
                <UserPlus className="h-3 w-3" />
                + Player
              </button>
            )}
            {isHost && room.players.length < (selectedPlugin?.minPlayers ?? 2) && (
              <button
                type="button"
                onClick={onFillBots}
                className="flex items-center gap-1 rounded-lg border border-violet-500/50 bg-violet-500/15 hover:bg-violet-500/25 px-2 py-1 text-[11px] font-bold text-violet-200 transition cursor-pointer"
              >
                <Bot className="h-3 w-3" />
                Fill Bots
              </button>
            )}
            {isHost && room.players.length < (selectedPlugin?.maxPlayers ?? 8) && (
              <button
                type="button"
                onClick={onAddBot}
                className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-1 text-[11px] font-bold text-cyan-200 transition cursor-pointer"
              >
                <Bot className="h-3 w-3" />
                + Bot
              </button>
            )}
            <span className="text-[11px] text-slate-500">
              Min {selectedPlugin?.minPlayers ?? 2}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {room.players.map((p) => {
            const isLeader = topLeaderId === p.playerId;
            return (
              <div
                key={p.playerId}
                className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-9 w-9 rounded-xl flex items-center justify-center text-lg shrink-0 border"
                    style={{
                      backgroundColor: `${p.color}20`,
                      borderColor: `${p.color}88`,
                    }}
                  >
                    {p.emoji}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-100 truncate">
                        {p.nickname}
                      </span>
                      {p.playerId === myPlayerId && (
                        <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                          You
                        </span>
                      )}
                      {isLeader && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          p.isConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                      <span className="text-slate-400">
                        {p.isBot
                          ? 'Local AI'
                          : p.isLocal
                            ? 'Same phone'
                            : p.isHost
                              ? 'Host'
                              : p.isConnected
                                ? 'Online'
                                : 'Reconnecting...'}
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
                    <UserX className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {room.spectators.length > 0 && (
          <div className="pt-2 border-t border-slate-800/70 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <Eye className="h-3.5 w-3.5 text-slate-500" />
            <span>Spectating:</span>
            {room.spectators.map((s) => (
              <span key={s.playerId} className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
                {s.emoji} {s.nickname}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Session Leaderboard */}
      {room.leaderboard.length > 0 && (
        <div className="glass-panel rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Crown className="h-4 w-4" />
            Session Leaderboard
          </div>
          <div className="space-y-1.5">
            {room.leaderboard.slice(0, 6).map((entry, idx) => (
              <div
                key={entry.playerId}
                className="flex items-center justify-between rounded-xl bg-slate-900/60 border border-slate-800/80 px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-slate-500 w-4">#{idx + 1}</span>
                  <span>{entry.emoji}</span>
                  <span className="font-semibold truncate" style={{ color: entry.color }}>
                    {entry.nickname}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                  <span className="text-white font-bold">{entry.wins}W</span>
                  <span className="text-slate-400">{entry.played}G</span>
                  {entry.streak >= 2 && (
                    <span className="text-amber-300 font-bold">🔥{entry.streak}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Turn Timer & Bot Pace */}
      <div className="glass-panel rounded-3xl px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Timer className="h-4 w-4 text-cyan-400" />
            Turn Timer
          </div>
          <div className="flex items-center gap-1">
            {TIMER_OPTIONS.map((sec) => {
              const active = room.turnTimerSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSetTurnTimer(sec)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold border transition ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700/70 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              );
            })}
          </div>
        </div>

        {(isSolo || room.players.some((p) => p.isBot)) && (
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
              <Bot className="h-4 w-4" />
              Bot Pace
            </div>
            <div className="flex items-center gap-1">
              {(['chill', 'normal', 'smart'] as BotDifficulty[]).map((diff) => {
                const active = room.botDifficulty === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onSetBotDifficulty(diff)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize border transition ${
                      active
                        ? 'border-violet-400/70 bg-violet-500/20 text-violet-200'
                        : 'border-slate-700/70 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {diff}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Game Picker + Search + Filters + Random */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Select Game ({filteredPlugins.length})
          </div>
          <div className="flex items-center gap-1.5">
            {isHost && (
              <button
                type="button"
                onClick={handleRandomGame}
                className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-1 text-[11px] font-bold text-amber-200 transition cursor-pointer"
              >
                <Dices className="h-3.5 w-3.5" />
                Random
              </button>
            )}
            {selectedPlugin && (
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/70 hover:border-cyan-400/50 px-2 py-1 text-[11px] font-semibold text-slate-300 transition cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
                Rules
              </button>
            )}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${GAME_PLUGINS.length} games (e.g. shadow, hide, gops, coup, bingo, ludo)...`}
            className="w-full rounded-xl bg-slate-950/70 border border-slate-800 focus:border-cyan-400/70 focus:outline-none pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-600"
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

        {/* Recently Played Quick Chips */}
        {recentPlugins.length > 0 && isHost && !searchQuery && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0">Recent:</span>
            {recentPlugins.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectGame(p.id)}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                  p.id === room.selectedGameId
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-600'
                }`}
              >
                {p.icon} {p.name}
              </button>
            ))}
          </div>
        )}

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORY_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCategoryFilter(pill.id)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition cursor-pointer ${
                categoryFilter === pill.id
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Play Style Pills */}
        <div className="flex flex-wrap gap-1.5">
          {STYLE_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStyleFilter(pill.id)}
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border transition cursor-pointer ${
                styleFilter === pill.id
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/40 text-slate-500 hover:text-slate-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setBotOnlyFilter((v) => !v)}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border transition cursor-pointer flex items-center gap-1 ${
              botOnlyFilter
                ? 'border-violet-400/70 bg-violet-500/20 text-violet-200'
                : 'border-slate-800 bg-slate-900/40 text-slate-500 hover:text-slate-300'
            }`}
          >
            <Bot className="h-2.5 w-2.5" />
            Bot Ready
          </button>
          <button
            type="button"
            onClick={() => setFavOnlyFilter((v) => !v)}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border transition cursor-pointer flex items-center gap-1 ${
              favOnlyFilter
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-800 bg-slate-900/40 text-slate-500 hover:text-slate-300'
            }`}
          >
            <Star className={`h-2.5 w-2.5 ${favOnlyFilter ? 'fill-amber-300' : ''}`} />
            Favs{favorites.length > 0 ? ` (${favorites.length})` : ''}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-0.5">
          {filteredPlugins.map((plugin) => {
            const active = plugin.id === room.selectedGameId;
            const isFav = favorites.includes(plugin.id);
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
                className={`rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'bg-slate-800/90 shadow-lg'
                    : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                style={
                  active
                    ? {
                        borderColor: `${plugin.accentColor}99`,
                        boxShadow: `0 0 22px ${plugin.accentColor}22`,
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl shrink-0">{plugin.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white truncate">{plugin.name}</div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-1">
                        <span>{plugin.minPlayers}–{plugin.maxPlayers}p</span>
                        <span>·</span>
                        <span>~{plugin.avgMinutes ?? (plugin.category === 'arcade' ? 1 : plugin.category === 'simultaneous' ? 2 : 4)}m</span>
                        <span>·</span>
                        <span>{plugin.playStyle === 'silent' ? 'Silent' : plugin.playStyle === 'hangout' ? 'Party' : 'Both'}</span>
                        {(plugin.getBotAction || plugin.getBotMove || plugin.getAutoMove) && (
                          <span className="text-violet-300 font-semibold">· 🤖</span>
                        )}
                        {plugin.supports2v2 && (
                          <span className="rounded bg-cyan-500/15 border border-cyan-400/30 px-1 text-[9px] font-bold text-cyan-200">2v2</span>
                        )}
                        {plugin.passAndPlayReady !== false && (
                          <span className="rounded bg-amber-500/15 border border-amber-400/30 px-1 text-[9px] font-bold text-amber-200">P&amp;P</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {tournamentOpen && isHost && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleInTournament(plugin.id);
                        }}
                        className={`rounded-lg px-1.5 py-0.5 text-[10px] font-black border transition cursor-pointer ${
                          tournamentQueue.includes(plugin.id)
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-amber-300 hover:border-amber-400'
                        }`}
                      >
                        {tournamentQueue.includes(plugin.id)
                          ? `#${tournamentQueue.indexOf(plugin.id) + 1}`
                          : '+T'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRulesPluginId(plugin.id);
                        setRulesOpen(true);
                      }}
                      aria-label={`Rules for ${plugin.name}`}
                      className="rounded-lg p-1 text-slate-500 hover:text-cyan-300 hover:bg-slate-700/60 transition cursor-pointer"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(plugin.id);
                      }}
                      aria-label={isFav ? `Remove ${plugin.name} from favorites` : `Favorite ${plugin.name}`}
                      className="rounded-lg p-1 hover:bg-slate-700/60 transition cursor-pointer"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isFav ? 'fill-amber-300 text-amber-300' : 'text-slate-600 hover:text-slate-300'
                        }`}
                      />
                    </button>
                    {active && (
                      <span
                        className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: `${plugin.accentColor}22`,
                          color: plugin.accentColor,
                        }}
                      >
                        ✓
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-snug">
                  {plugin.tagline}
                </p>
              </div>
            );
          })}
          {filteredPlugins.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-slate-500">
              No games match this filter yet — try All!
            </div>
          )}
        </div>

        {/* Game-Specific Settings */}
        {SettingsComp && selectedPlugin && (
          <div className="pt-2 border-t border-slate-800/80">
            <SettingsComp
              config={room.gameConfig ?? selectedPlugin.defaultConfig}
              onChange={(next) => onUpdateConfig(selectedPlugin.id, next)}
              disabled={!isHost}
            />
          </div>
        )}
      </div>

      {/* Party Cup Mode Builder */}
      {isHost && (
        <div className="glass-panel rounded-3xl p-4 space-y-2.5 border border-amber-500/35">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
              <Trophy className="h-4 w-4" />
              Party Cup Mode (3 / 5 / 7 Rounds · +3/+2/+1)
            </div>
            <button
              type="button"
              onClick={() => setTournamentOpen((v) => !v)}
              className={`rounded-xl border px-3 py-1 text-[11px] font-black cursor-pointer ${
                tournamentOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-amber-400/50 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200'
              }`}
            >
              {tournamentOpen ? 'Hide' : '🏆 Party Cup'}
            </button>
          </div>
          {tournamentOpen && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex gap-1">
                  {([3, 5, 7] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setTournamentSize(sz);
                        setTournamentQueue((q) => q.slice(0, sz));
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                        tournamentSize === sz
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      {sz} Rounds
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={autoFillTournament}
                  className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1 font-bold text-cyan-200 cursor-pointer"
                >
                  🎲 Auto-Pick {tournamentSize}
                </button>
              </div>
              <div className="text-[11px] text-slate-400">
                Tap <strong className="text-amber-300">+T</strong> on game cards above (or click Auto-Pick) to queue games: <strong>{tournamentQueue.length}/{tournamentSize}</strong>
              </div>
              {tournamentQueue.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {tournamentQueue.map((id, i) => {
                    const pl = getGamePlugin(id);
                    return (
                      <button
                        key={`${id}_${i}`}
                        type="button"
                        onClick={() => toggleInTournament(id)}
                        className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-100 cursor-pointer"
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
                onClick={() => onStartTournament(tournamentQueue)}
                className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 py-3 text-sm font-black text-slate-950 cursor-pointer disabled:cursor-not-allowed transition"
              >
                🏆 Start Party Cup ({tournamentQueue.length} Rounds)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Host Start Button (+ 1-tap Fill Bots & Start for 3-4+ player games!) */}
      <div className="pb-4 space-y-2">
        {isHost ? (
          room.players.length < (selectedPlugin?.minPlayers ?? 2) ? (
            <button
              type="button"
              onClick={onFillBotsAndStart}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-violet-500 hover:bg-violet-400 py-4 text-base font-black text-white shadow-[0_0_28px_rgba(139,92,246,0.35)] transition active:scale-[0.99] cursor-pointer"
            >
              <Bot className="h-5 w-5" />
              Fill {selectedPlugin!.minPlayers - room.players.length} Bot(s) &amp; Start {selectedPlugin?.name}
            </button>
          ) : (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 py-4 text-base font-black text-slate-950 shadow-[0_0_30px_rgba(34,211,238,0.28)] transition active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="h-5 w-5 fill-current" />
              Start {selectedPlugin?.name ?? 'Match'}
            </button>
          )
        ) : (
          <div className="w-full rounded-2xl border border-slate-800 bg-slate-900/60 py-3.5 text-center text-sm font-semibold text-slate-400">
            Waiting for host to start <span className="text-white">{selectedPlugin?.name}</span>...
          </div>
        )}
      </div>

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
