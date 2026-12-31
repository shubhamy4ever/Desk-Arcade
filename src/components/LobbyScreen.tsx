import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronRight,
  Crown,
  Dices,
  Eye,
  HelpCircle,
  Play,
  QrCode,
  Search,
  Settings,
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
import type { UserPreferences } from '../network/storage';
import type {
  BotDifficulty,
  GameCategory,
  RoomPublicView,
  ServerInfo,
  TurnTimerOption,
} from '../types/protocol';
import { ModalShell } from './ModalShell';
import { QrCodeCard } from './QrCodeCard';
import { SettingsModal } from './SettingsModal';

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
  prefs?: UserPreferences;
  onUpdatePrefs?: (patch: Partial<UserPreferences>) => void;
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

/** Curated crowd-pleasers shown on the default Top Picks tab */
const TOP_PICK_IDS = [
  'bluff',
  'chain-reaction',
  'exploding-kittens',
  'taco-cat',
  'uno-house',
  'school-bingo',
  'sumo-wrestling',
  'ludo',
  'coup',
  'air-hockey',
  'sushi-stack',
  'crocodile-chomp',
  'shadow-stalk-live',
  'teen-patti',
];

type CatalogueTab = 'top' | 'arcade' | 'cards' | 'party' | 'grid' | 'board' | 'physics' | 'all';

const CATEGORY_TABS: Array<{ id: CatalogueTab; label: string }> = [
  { id: 'top', label: '★ Top Picks' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'cards', label: 'Cards' },
  { id: 'party', label: 'Party' },
  { id: 'grid', label: 'Grid' },
  { id: 'board', label: 'Board' },
  { id: 'physics', label: 'Physics' },
  { id: 'all', label: `All (${GAME_PLUGINS.length})` },
];

const CAT_COLORS: Record<GameCategory, { tint: string; text: string; label: string }> = {
  arcade: { tint: 'bg-[#F59E0B]/18', text: 'text-[#FBBF24]', label: 'Arcade' },
  simultaneous: { tint: 'bg-[#F59E0B]/18', text: 'text-[#FBBF24]', label: 'Quick' },
  cards: { tint: 'bg-[#E85D75]/18', text: 'text-[#F48B9D]', label: 'Cards' },
  grid: { tint: 'bg-[#6384F5]/18', text: 'text-[#8EA6FA]', label: 'Grid' },
  board: { tint: 'bg-[#34C77B]/18', text: 'text-[#63D99B]', label: 'Board' },
  physics: { tint: 'bg-[#2FB8AC]/18', text: 'text-[#64D1C7]', label: 'Physics' },
  party: { tint: 'bg-[#9B7BF7]/18', text: 'text-[#B9A2FA]', label: 'Party' },
};

type PartyMixId = 'favourites' | 'quick' | 'cards' | 'board' | 'random';

const PARTY_MIXES: Array<{ id: PartyMixId; label: string; desc: string }> = [
  { id: 'favourites', label: 'Crowd Favourites', desc: 'Bluff, UNO, Sumo, Sushi & more' },
  { id: 'quick', label: 'Quick Arcade', desc: 'Fast 1-minute reflex battles' },
  { id: 'cards', label: 'Cards & Bluff', desc: 'Mind games & trick takers' },
  { id: 'board', label: 'Board & Grid', desc: 'Ludo, Bingo, Dots & strategy' },
  { id: 'random', label: 'Surprise Mix', desc: 'Shuffled from all 77 games' },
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
  prefs,
  onUpdatePrefs,
  onToggleKeepScreenOn,
  onSelectGame,
  onToggleFavorite,
  onUpdateConfig,
  onSetTurnTimer,
  onSetBotDifficulty,
  onAddBot,
  onFillBots: _onFillBots,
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
  const [activeTab, setActiveTab] = useState<CatalogueTab>('top');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewGameId, setPreviewGameId] = useState<string | null>(null);
  const [rulesExpanded, setRulesExpanded] = useState(false);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [partyCupOpen, setPartyCupOpen] = useState(false);
  const [cupRounds, setCupRounds] = useState<3 | 5 | 7>(5);
  const [cupMix, setCupMix] = useState<PartyMixId>('favourites');

  useEffect(() => {
    if (serverInfo?.primaryIp) {
      setSelectedIp((prev) =>
        serverInfo.ips.includes(prev) ? prev : serverInfo.primaryIp
      );
    }
  }, [serverInfo]);

  const previewPlugin = previewGameId ? getGamePlugin(previewGameId) : undefined;
  const PreviewSettingsComp = previewPlugin?.renderSettings;
  const topLeaderId = room.leaderboard[0]?.wins > 0 ? room.leaderboard[0].playerId : null;

  const visibleGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    // Searching always searches across all 77 games!
    if (q) {
      return GAME_PLUGINS.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.tagline.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
    }
    if (activeTab === 'all') return GAME_PLUGINS;
    if (activeTab === 'top') {
      const ids = new Set<string>([...favorites, ...recents, ...TOP_PICK_IDS]);
      const ordered: typeof GAME_PLUGINS = [];
      for (const id of ids) {
        const pl = getGamePlugin(id);
        if (pl && !ordered.some((x) => x.id === pl.id)) ordered.push(pl);
      }
      return ordered.slice(0, 18);
    }
    if (activeTab === 'arcade') {
      return GAME_PLUGINS.filter((p) => p.category === 'arcade' || p.category === 'simultaneous');
    }
    return GAME_PLUGINS.filter((p) => p.category === activeTab);
  }, [activeTab, searchQuery, favorites, recents]);

  const handleTileTap = (gameId: string) => {
    if (isHost) onSelectGame(gameId);
    setRulesExpanded(false);
    setPreviewGameId(gameId);
  };

  const handleSurpriseMe = () => {
    const pool = visibleGames.length > 0 ? visibleGames : GAME_PLUGINS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) handleTileTap(pick.id);
  };

  const buildPartyCupQueue = (mix: PartyMixId, count: number): string[] => {
    let pool = GAME_PLUGINS;
    if (mix === 'favourites') {
      pool = TOP_PICK_IDS.map((id) => getGamePlugin(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    } else if (mix === 'quick') {
      pool = GAME_PLUGINS.filter((p) => p.category === 'arcade' || p.category === 'simultaneous');
    } else if (mix === 'cards') {
      pool = GAME_PLUGINS.filter((p) => p.category === 'cards');
    } else if (mix === 'board') {
      pool = GAME_PLUGINS.filter((p) => p.category === 'board' || p.category === 'grid');
    }
    if (pool.length < 2) pool = GAME_PLUGINS;
    return [...pool]
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.min(count, pool.length))
      .map((p) => p.id);
  };

  const handleLaunchPreviewGame = () => {
    if (!previewPlugin || !isHost) return;
    if (room.selectedGameId !== previewPlugin.id) {
      onSelectGame(previewPlugin.id);
    }
    setPreviewGameId(null);
    if (room.players.length < previewPlugin.minPlayers) {
      onFillBotsAndStart();
    } else {
      onStartGame();
    }
  };

  const renderPlayersSection = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-[#E2E4F0] flex items-center gap-1.5">
          <Users className="h-4 w-4 text-[#FF8A70]" />
          <span>Players ({room.players.length})</span>
        </div>
        <div className="flex items-center gap-1.5">
          {isPassAndPlay && room.players.length < 8 && (
            <button
              type="button"
              onClick={onAddLocalPlayer}
              className="inline-flex items-center gap-1 rounded-xl bg-[#2E3144] border border-white/[0.08] hover:bg-[#3A3E56] px-2.5 py-1.5 text-[11px] font-semibold text-[#F7CA63] cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Player
            </button>
          )}
          {isHost && room.players.length < 8 && (
            <button
              type="button"
              onClick={onAddBot}
              className="inline-flex items-center gap-1 rounded-xl bg-[#2E3144] border border-white/[0.08] hover:bg-[#3A3E56] px-2.5 py-1.5 text-[11px] font-semibold text-[#63D99B] cursor-pointer"
            >
              <Bot className="h-3.5 w-3.5" />
              + Bot
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        {room.players.map((p) => (
          <div
            key={p.playerId}
            className="flex items-center justify-between rounded-2xl bg-[#1A1B26] border border-white/[0.07] px-3 py-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-8 w-8 rounded-full flex items-center justify-center text-base shrink-0 border-2"
                style={{ backgroundColor: `${p.color}22`, borderColor: p.color }}
              >
                {p.emoji}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#F5F6FA] truncate">{p.nickname}</span>
                  {p.playerId === myPlayerId && (
                    <span className="rounded-full bg-[#FF6B4A]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#FF9C85]">
                      You
                    </span>
                  )}
                  {topLeaderId === p.playerId && <Crown className="h-3 w-3 text-[#F4B740] shrink-0" />}
                </div>
                <div className="text-[10px] text-[#A3A7C0] flex items-center gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      p.isConnected ? 'bg-[#34C77B]' : 'bg-[#F4B740]'
                    }`}
                  />
                  <span>
                    {p.isBot ? 'Bot' : p.isLocal ? 'Local' : p.isHost ? 'Host' : p.isConnected ? 'Online' : 'Reconnecting'}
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
                className="rounded-lg p-1.5 text-[#8589A6] hover:text-[#E85D75] hover:bg-[#E85D75]/10 cursor-pointer"
              >
                <UserX className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {room.spectators.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#A3A7C0]">
          <Eye className="h-3.5 w-3.5" />
          <span>Watching:</span>
          {room.spectators.map((s) => (
            <span key={s.playerId} className="rounded-full bg-[#2E3144] px-2 py-0.5 text-[#E2E4F0]">
              {s.emoji} {s.nickname}
            </span>
          ))}
        </div>
      )}

      {!isSolo && !isPassAndPlay && isHost && serverInfo && (
        <button
          type="button"
          onClick={() => {
            setRoomDrawerOpen(false);
            setQrOpen(true);
          }}
          className="w-full rounded-2xl btn-3d-surface py-2.5 px-3 text-xs flex items-center justify-between cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#F4B740]" />
            <span>Invite QR · {selectedIp}:{serverInfo.httpPort}</span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[#A3A7C0]" />
        </button>
      )}
    </div>
  );

  const renderOptionsSection = () => (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C6CAE0]">
          <Timer className="h-3.5 w-3.5 text-[#6384F5]" />
          Turn Timer
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#1A1B26] p-1 border border-white/[0.06]">
          {TIMER_OPTIONS.map((sec) => {
            const active = room.turnTimerSeconds === sec;
            return (
              <button
                key={sec}
                type="button"
                disabled={!isHost}
                onClick={() => onSetTurnTimer(sec)}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  active ? 'bg-[#2E3144] text-white' : 'text-[#A3A7C0] hover:text-white'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C6CAE0]">
          <Bot className="h-3.5 w-3.5 text-[#34C77B]" />
          Bot Skill
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#1A1B26] p-1 border border-white/[0.06]">
          {(['chill', 'normal', 'smart'] as BotDifficulty[]).map((diff) => {
            const active = room.botDifficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                disabled={!isHost}
                onClick={() => onSetBotDifficulty(diff)}
                className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                  active ? 'bg-[#2E3144] text-white' : 'text-[#A3A7C0] hover:text-white'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {diff}
              </button>
            );
          })}
        </div>
      </div>

      {isHost && (
        <button
          type="button"
          onClick={onToggleKeepScreenOn}
          className="w-full flex items-center justify-between rounded-xl bg-[#1A1B26] border border-white/[0.07] px-3 py-2 text-xs font-semibold text-[#E2E4F0] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Sun className={`h-4 w-4 ${keepScreenOn ? 'text-[#F4B740]' : 'text-[#8589A6]'}`} />
            Keep Screen Awake
          </span>
          <span className={keepScreenOn ? 'text-[#F4B740]' : 'text-[#8589A6]'}>
            {keepScreenOn ? 'On' : 'Off'}
          </span>
        </button>
      )}
    </div>
  );

  return (
    <div className="tabletop-bg min-h-full w-full safe-area-pad">
      <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 py-4 lg:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
          {/* ─── DESKTOP LEFT SIDEBAR (≥1024px) ─── */}
          <aside className="hidden lg:block lg:sticky lg:top-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] px-3 py-2 text-xs font-semibold text-[#E2E4F0] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Lobby #{room.roomCode}
              </button>
              {prefs && onUpdatePrefs && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open settings"
                  className="h-9 w-9 rounded-xl bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] text-[#D7DAE8] flex items-center justify-center cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="rounded-3xl bg-[#242636] border border-white/[0.08] p-4 space-y-4">
              {renderPlayersSection()}
              <div className="border-t border-white/[0.08] pt-4">
                {renderOptionsSection()}
              </div>
            </div>

            {isHost && (
              <button
                type="button"
                onClick={() => setPartyCupOpen(true)}
                className="w-full rounded-2xl btn-3d-gold py-3 px-4 flex items-center justify-between text-sm cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Trophy className="h-4 w-4" />
                  <span>Party Cup</span>
                </span>
                <span className="text-xs opacity-80">3 / 5 / 7 Rounds</span>
              </button>
            )}
          </aside>

          {/* ─── MAIN STAGE (MOBILE HEADER + SEARCH + TABS + VISUAL TILE GRID) ─── */}
          <main className="space-y-3.5 min-w-0">
            {/* Compact Mobile Top Header (<1024px) */}
            <div className="flex lg:hidden items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={onLeave}
                  aria-label="Back to home"
                  className="h-9 w-9 rounded-xl bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] text-[#E2E4F0] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <h2 className="text-base font-bold text-[#F5F6FA] truncate">Lobby</h2>
                <button
                  type="button"
                  onClick={() => setRoomDrawerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] px-2.5 py-1 text-xs font-bold text-[#F5F6FA] shrink-0 cursor-pointer tabular-nums"
                >
                  <Users className="h-3.5 w-3.5 text-[#FF8A70]" />
                  {room.players.length}
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setPartyCupOpen(true)}
                    className="rounded-full btn-3d-gold px-3 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trophy className="h-3 w-3" />
                    <span>Cup</span>
                  </button>
                )}
                {prefs && onUpdatePrefs && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open settings"
                    className="h-9 w-9 rounded-xl bg-[#242636] border border-white/[0.08] text-[#D7DAE8] flex items-center justify-center cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Search Bar + Surprise Me */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="h-4 w-4 text-[#8589A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${GAME_PLUGINS.length} games…`}
                  className="w-full h-11 rounded-2xl bg-[#242636] border border-white/[0.08] focus:border-[#FF6B4A] focus:outline-none pl-10 pr-9 text-sm text-white placeholder:text-[#7E829C]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8589A6] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSurpriseMe}
                className="h-11 px-3.5 rounded-2xl btn-3d-surface text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Dices className="h-4 w-4 text-[#F4B740]" />
                <span className="hidden sm:inline">Surprise Me</span>
              </button>
            </div>

            {/* Single Horizontal-Scroll Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORY_TABS.map((tab) => {
                const active = !searchQuery && activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTab(tab.id);
                    }}
                    className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#FF6B4A] text-white'
                        : 'bg-[#242636] border border-white/[0.08] text-[#C6CAE0] hover:bg-[#2E3144] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Compact Playful Visual Game Tiles (2-col mobile, 3-col tablet, 4-col desktop) */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 pb-6">
              {visibleGames.map((plugin) => {
                const isFav = favorites.includes(plugin.id);
                const cat = CAT_COLORS[plugin.category];
                return (
                  <button
                    key={plugin.id}
                    type="button"
                    onClick={() => handleTileTap(plugin.id)}
                    className="library-card-perf relative rounded-3xl bg-[#242636] border border-white/[0.08] border-b-4 border-b-[#151621] hover:bg-[#2E3144] active:border-b active:translate-y-[2px] p-3.5 text-left flex flex-col justify-between gap-3 transition cursor-pointer min-h-[132px]"
                  >
                    {/* Top Row: Icon Square + Favourite Star */}
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className={`h-12 w-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${cat.tint}`}>
                        {plugin.icon}
                      </div>
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={isFav ? `Unfavorite ${plugin.name}` : `Favorite ${plugin.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(plugin.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onToggleFavorite(plugin.id);
                          }
                        }}
                        className="p-1.5 -mr-1 -mt-1 rounded-xl hover:bg-white/[0.08] transition"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFav ? 'fill-[#F4B740] text-[#F4B740]' : 'text-[#6E728E]'
                          }`}
                        />
                      </span>
                    </div>

                    {/* Title + Compact Meta Chip */}
                    <div className="space-y-1.5 w-full">
                      <div className="text-[15px] font-bold text-[#F5F6FA] leading-tight line-clamp-2">
                        {plugin.name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded-lg bg-[#1A1B26] px-2 py-0.5 text-[10px] font-semibold text-[#C6CAE0] tabular-nums">
                          {plugin.minPlayers}–{plugin.maxPlayers}p
                        </span>
                        {plugin.supports2v2 && (
                          <span className="rounded-lg bg-[#6384F5]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#A8BAFA]">
                            2v2
                          </span>
                        )}
                        {plugin.playStyle === 'silent' && (
                          <span className="rounded-lg bg-[#34C77B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#7CE0AC]">
                            Silent
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

              {visibleGames.length === 0 && (
                <div className="col-span-full rounded-3xl bg-[#242636] border border-white/[0.08] py-12 text-center space-y-1.5">
                  <div className="text-sm font-bold text-[#F5F6FA]">No games found</div>
                  <p className="text-xs text-[#A3A7C0]">Try a different word or switch tabs.</p>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* ─── GAME PREVIEW / OPTIONS MODAL (Portal ModalShell) ─── */}
      <ModalShell
        open={Boolean(previewPlugin)}
        title={previewPlugin?.name ?? ''}
        subtitle={
          previewPlugin
            ? `${previewPlugin.minPlayers}–${previewPlugin.maxPlayers} players · ~${
                previewPlugin.avgMinutes ?? 3
              }m · ${CAT_COLORS[previewPlugin.category].label}`
            : undefined
        }
        icon={
          previewPlugin ? (
            <div
              className={`h-12 w-12 rounded-2xl flex items-center justify-center text-3xl ${
                CAT_COLORS[previewPlugin.category].tint
              }`}
            >
              {previewPlugin.icon}
            </div>
          ) : undefined
        }
        onClose={() => setPreviewGameId(null)}
        footer={
          previewPlugin ? (
            isHost ? (
              <button
                type="button"
                onClick={handleLaunchPreviewGame}
                className="w-full rounded-2xl btn-3d-coral py-3.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                {room.players.length < previewPlugin.minPlayers
                  ? `Fill ${previewPlugin.minPlayers - room.players.length} Bot(s) & Play`
                  : 'Play Now'}
              </button>
            ) : (
              <div className="w-full rounded-2xl bg-[#1A1B26] py-3 text-center text-xs font-semibold text-[#A3A7C0]">
                Waiting for host to start…
              </div>
            )
          ) : undefined
        }
      >
        {previewPlugin && (
          <div className="space-y-4">
            <p className="text-sm text-[#D7DAE8] leading-relaxed">
              {previewPlugin.tagline}
            </p>

            {/* Game-Specific Variants / Settings */}
            {PreviewSettingsComp && (
              <div className="rounded-2xl bg-[#1A1B26] border border-white/[0.08] p-3.5 space-y-2">
                <div className="text-xs font-bold text-[#F5F6FA]">Game Options</div>
                <PreviewSettingsComp
                  config={
                    room.selectedGameId === previewPlugin.id && room.gameConfig
                      ? room.gameConfig
                      : previewPlugin.defaultConfig
                  }
                  onChange={(next) => {
                    if (isHost) {
                      if (room.selectedGameId !== previewPlugin.id) onSelectGame(previewPlugin.id);
                      onUpdateConfig(previewPlugin.id, next);
                    }
                  }}
                  disabled={!isHost}
                />
              </div>
            )}

            {/* Expandable Quick Rules */}
            <div className="rounded-2xl bg-[#1A1B26] border border-white/[0.08] overflow-hidden">
              <button
                type="button"
                onClick={() => setRulesExpanded((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[#E2E4F0] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[#F4B740]" />
                  Quick Rules
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#A3A7C0] transition-transform ${
                    rulesExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {rulesExpanded && (
                <ul className="px-3.5 pb-3.5 space-y-2 text-xs text-[#C6CAE0] border-t border-white/[0.06] pt-2.5">
                  {previewPlugin.rulesSummary.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-[#F4B740] font-bold tabular-nums">{i + 1}.</span>
                      <span className="leading-snug">{line}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {/* ─── MOBILE PLAYERS / QR / OPTIONS MODAL (Portal ModalShell) ─── */}
      <ModalShell
        open={roomDrawerOpen}
        title="Room Setup"
        subtitle={`Room #${room.roomCode} · ${
          isPassAndPlay ? 'Pass & Play' : isSolo ? 'Solo vs Bots' : 'LAN Party'
        }`}
        onClose={() => setRoomDrawerOpen(false)}
        footer={
          <button
            type="button"
            onClick={() => setRoomDrawerOpen(false)}
            className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer"
          >
            Done
          </button>
        }
      >
        <div className="space-y-5">
          {renderPlayersSection()}
          <div className="border-t border-white/[0.08] pt-4">
            {renderOptionsSection()}
          </div>
        </div>
      </ModalShell>

      {/* ─── PARTY CUP MODAL (Portal ModalShell — ALWAYS visible CTA, zero overflow) ─── */}
      <ModalShell
        open={partyCupOpen && isHost}
        title="Party Cup"
        subtitle="Multi-round tournament · +3 / +2 / +1 scoring"
        icon={
          <div className="h-10 w-10 rounded-xl bg-[#F4B740]/20 text-[#F4B740] flex items-center justify-center">
            <Trophy className="h-5 w-5" />
          </div>
        }
        onClose={() => setPartyCupOpen(false)}
        footer={
          <button
            type="button"
            onClick={() => {
              const queue = buildPartyCupQueue(cupMix, cupRounds);
              setPartyCupOpen(false);
              onStartTournament(queue);
            }}
            className="w-full rounded-2xl btn-3d-gold py-3.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trophy className="h-4 w-4" />
            Start Party Cup ({cupRounds} Rounds)
          </button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#E2E4F0]">Number of Rounds</div>
            <div className="grid grid-cols-3 gap-2">
              {([3, 5, 7] as const).map((sz) => {
                const active = cupRounds === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setCupRounds(sz)}
                    className={`rounded-2xl py-3 text-sm font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-[#F4B740]/20 border-[#F4B740] text-[#FFE5A3]'
                        : 'bg-[#1A1B26] border-white/[0.08] text-[#C6CAE0] hover:bg-[#2E3144]'
                    }`}
                  >
                    {sz} Games
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#E2E4F0]">Choose Game Mix</div>
            <div className="space-y-2">
              {PARTY_MIXES.map((m) => {
                const active = cupMix === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCupMix(m.id)}
                    className={`w-full rounded-2xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? 'bg-[#2E3144] border-[#FF6B4A] text-white'
                        : 'bg-[#1A1B26] border-white/[0.08] text-[#D7DAE8] hover:bg-[#282B3E]'
                    }`}
                  >
                    <div className="text-sm font-bold">{m.label}</div>
                    <div className="text-xs text-[#A3A7C0]">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </ModalShell>

      {/* ─── HOST QR MODAL (Portal ModalShell) ─── */}
      <ModalShell
        open={Boolean(qrOpen && isHost && serverInfo)}
        title="Invite Friends"
        subtitle="Scan with any phone camera on the same Wi-Fi"
        onClose={() => setQrOpen(false)}
        footer={
          <button
            type="button"
            onClick={() => setQrOpen(false)}
            className="w-full rounded-2xl btn-3d-surface py-2.5 text-sm cursor-pointer"
          >
            Close
          </button>
        }
      >
        {serverInfo && (
          <div className="space-y-3">
            <QrCodeCard
              ips={serverInfo.ips}
              httpPort={serverInfo.httpPort}
              selectedIp={selectedIp}
              onSelectIp={setSelectedIp}
              shareUrl={serverInfo.shareUrl}
              roomCode={serverInfo.roomCode}
            />
            <div className="rounded-xl bg-[#1A1B26] border border-white/[0.08] px-3 py-2 text-xs text-[#A3A7C0] text-center">
              Office Wi-Fi blocking phones? Switch on <strong className="text-[#F5F6FA]">Mobile Hotspot</strong> (Data off).
            </div>
          </div>
        )}
      </ModalShell>

      {/* Settings Modal */}
      {prefs && onUpdatePrefs && (
        <SettingsModal
          open={settingsOpen}
          prefs={prefs}
          onUpdatePrefs={onUpdatePrefs}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};
