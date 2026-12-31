import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, LayoutGrid, RotateCcw, ScrollText, Shuffle, Trophy } from 'lucide-react';
import { playSfx } from '../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../engines/fx';
import { getGamePlugin } from '../games/registry';
import type { ReactionEvent, RoomPublicView } from '../types/protocol';
import { QUICK_REACTIONS } from '../types/protocol';
import { GameLogDrawer } from './GameLogDrawer';
import { ReactionOverlay } from './ReactionOverlay';

interface VictoryScreenProps {
  room: RoomPublicView;
  myPlayerId: string;
  isHost: boolean;
  reactions: ReactionEvent[];
  onViewBoard?: () => void;
  onPlayAgain: () => void;
  onSwapTeams?: () => void;
  onNextTournamentGame?: () => void;
  onEndTournament?: () => void;
  onBackToLobby: () => void;
  onSendReaction: (emoji: string) => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  room,
  myPlayerId,
  isHost,
  reactions,
  onViewBoard,
  onPlayAgain,
  onSwapTeams,
  onNextTournamentGame,
  onEndTournament,
  onBackToLobby,
  onSendReaction,
}) => {
  const [logOpen, setLogOpen] = useState(false);
  const [cupCountdown, setCupCountdown] = useState<number | null>(
    room.tournament?.active && !room.tournament.championId && isHost ? 5 : null
  );
  const particlesRef = useRef<ParticleSystem | null>(null);
  const burstDoneRef = useRef(false);

  const winnerId = room.activeGame?.winnerId;
  const winner = room.players.find((p) => p.playerId === winnerId);
  const plugin = room.activeGame ? getGamePlugin(room.activeGame.gameId) : undefined;
  const logEntries = room.activeGame?.log ?? [];
  const iWon = winnerId === myPlayerId;
  const accent = winner?.color || '#F4B740';
  const durationSec = room.activeGame?.startedAt
    ? Math.max(1, Math.round((room.serverTime - room.activeGame.startedAt) / 1000))
    : null;
  const durationLabel =
    durationSec === null
      ? null
      : durationSec >= 60
        ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
        : `${durationSec}s`;

  const cupStandings = useMemo(() => {
    if (!room.tournament?.active) return [];
    return [...room.players]
      .map((p) => ({ player: p, pts: room.tournament?.scores[p.playerId] ?? 0 }))
      .sort((a, b) => b.pts - a.pts);
  }, [room.players, room.tournament]);

  useEffect(() => {
    playSfx(iWon || room.tournament?.championId ? 'winFanfare' : 'score');
  }, [iWon, room.tournament?.championId]);

  useEffect(() => {
    if (!isHost || !room.tournament?.active || room.tournament.championId || !onNextTournamentGame) {
      setCupCountdown(null);
      return;
    }
    if (cupCountdown === null) return;
    if (cupCountdown <= 0) {
      onNextTournamentGame();
      return;
    }
    const timer = setTimeout(() => setCupCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [cupCountdown, isHost, room.tournament, onNextTournamentGame]);

  return (
    <div className="tabletop-bg relative min-h-full w-full flex flex-col items-center justify-center px-4 py-8 overflow-hidden">
      <ArcadeCanvas
        className="pointer-events-none fixed inset-0 z-0"
        onFrame={({ ctx, width, height, dt }) => {
          if (!particlesRef.current) {
            particlesRef.current = new ParticleSystem(180, 12);
          }
          const ps = particlesRef.current;
          if (!burstDoneRef.current) {
            burstDoneRef.current = true;
            ps.burstConfetti(width * 0.25, height * 0.22, 30);
            ps.burstConfetti(width * 0.75, height * 0.22, 30);
            ps.burstConfetti(width * 0.5, height * 0.12, 34);
          }
          ctx.clearRect(0, 0, width, height);
          ps.update(dt);
          ps.render(ctx);
        }}
      />

      <div
        className="relative z-10 w-full max-w-md rounded-3xl bg-[#242636] border border-white/[0.1] p-6 text-center space-y-5 shadow-2xl animate-podium-rise"
      >
        <div className="flex flex-col items-center gap-2">
          <div
            className="h-20 w-20 rounded-3xl flex items-center justify-center text-5xl border-2"
            style={{
              backgroundColor: `${accent}24`,
              borderColor: accent,
            }}
          >
            {winner?.emoji || '🏆'}
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F4B740]/15 border border-[#F4B740]/35 px-3 py-1 text-xs font-bold text-[#F7CA63] mt-1">
            <Trophy className="h-3.5 w-3.5" />
            {room.tournament?.active
              ? `Party Cup · Round ${room.tournament.history.length}/${room.tournament.totalGames}`
              : `${plugin?.name ?? 'Match'} Results`}
          </div>
          <h2 className="text-3xl font-bold text-[#F5F6FA] tracking-tight">
            {room.tournament?.championId
              ? `${room.players.find((p) => p.playerId === room.tournament?.championId)?.nickname ?? 'Champion'} Wins the Cup!`
              : iWon
                ? 'You Won!'
                : winner
                  ? `${winner.nickname} Wins!`
                  : 'Draw!'}
          </h2>
          {durationLabel && (
            <div className="text-xs text-[#A3A7C0] tabular-nums">
              {durationLabel} · {room.players.length} players
            </div>
          )}
        </div>

        {/* Party Cup Podium Standings */}
        {room.tournament?.active && cupStandings.length > 0 && (
          <div className="rounded-2xl border border-[#F4B740]/30 bg-[#1A1B26] p-3 space-y-2 text-left">
            <div className="text-xs font-semibold text-[#F4B740] flex items-center justify-between px-1">
              <span>Party Cup Standings</span>
              <span className="tabular-nums text-[11px] text-[#A3A7C0]">+3 / +2 / +1</span>
            </div>
            {cupStandings.slice(0, 4).map((entry, idx) => (
              <div key={entry.player.playerId} className="flex items-center justify-between text-xs px-1">
                <span className="font-semibold truncate" style={{ color: entry.player.color }}>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}{' '}
                  {entry.player.emoji} {entry.player.nickname}
                </span>
                <span className="font-mono font-bold text-[#F5F6FA] tabular-nums">{entry.pts} pts</span>
              </div>
            ))}
          </div>
        )}

        {/* Session Leaderboard */}
        {!room.tournament?.active && room.leaderboard.length > 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#1A1B26] p-3 space-y-1.5 text-left">
            {room.leaderboard.slice(0, 4).map((e, i) => (
              <div key={e.playerId} className="flex items-center justify-between text-xs px-1">
                <span className="truncate font-semibold" style={{ color: e.color }}>
                  #{i + 1} {e.emoji} {e.nickname}
                </span>
                <span className="font-mono text-[11px] text-[#D7DAE8] font-bold tabular-nums">
                  {e.wins}W{e.streak >= 2 ? ` 🔥${e.streak}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Reaction Strip */}
        <div className="flex items-center justify-center gap-2">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="h-10 w-10 rounded-xl bg-[#2E3144] border border-white/[0.08] hover:bg-[#3A3E56] active:scale-90 text-lg flex items-center justify-center transition cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {onViewBoard && (
            <button
              type="button"
              onClick={onViewBoard}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl btn-3d-surface py-2.5 text-xs cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-[#F4B740]" />
              Final Board
            </button>
          )}
          {logEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl btn-3d-surface py-2.5 text-xs cursor-pointer"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#9B7BF7]" />
              Log ({logEntries.length})
            </button>
          )}
        </div>

        {isHost ? (
          <div className="space-y-2.5 pt-1">
            {room.tournament?.active && !room.tournament.championId && onNextTournamentGame ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCupCountdown(null);
                    onNextTournamentGame();
                  }}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl btn-3d-gold py-3.5 text-sm cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  Next Round ({room.tournament.currentIndex + 2}/{room.tournament.totalGames})
                  {cupCountdown !== null && cupCountdown > 0 ? ` · ${cupCountdown}s` : ''}
                </button>
                {cupCountdown !== null && (
                  <button
                    type="button"
                    onClick={() => setCupCountdown(null)}
                    className="rounded-2xl btn-3d-surface px-3.5 text-xs cursor-pointer"
                  >
                    Pause
                  </button>
                )}
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={room.tournament?.championId && onEndTournament ? onEndTournament : onPlayAgain}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl btn-3d-coral py-3.5 text-sm cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  {room.tournament?.championId ? 'Finish Party Cup' : 'Play Again'}
                </button>
                {!room.tournament?.championId && onSwapTeams && room.players.length >= 2 && (
                  <button
                    type="button"
                    onClick={onSwapTeams}
                    title="Rotate seats/teams and rematch"
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl btn-3d-surface px-3.5 py-3.5 text-xs cursor-pointer"
                  >
                    <Shuffle className="h-4 w-4" />
                    Swap
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full flex items-center justify-center gap-2 rounded-2xl btn-3d-surface py-3 text-sm cursor-pointer"
            >
              <LayoutGrid className="h-4 w-4" />
              Back to Lobby
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#1A1B26] py-3 text-xs font-medium text-[#A3A7C0]">
            Waiting for host to start the next match…
          </div>
        )}
      </div>

      <GameLogDrawer
        open={logOpen}
        entries={logEntries}
        roomCode={room.roomCode}
        gameId={room.activeGame?.gameId}
        onClose={() => setLogOpen(false)}
      />

      <ReactionOverlay reactions={reactions} />
    </div>
  );
};
