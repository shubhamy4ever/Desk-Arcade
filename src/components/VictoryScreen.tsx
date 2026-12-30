import React, { useState } from 'react';
import { Eye, LayoutGrid, RotateCcw, ScrollText, Trophy } from 'lucide-react';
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
  onNextTournamentGame,
  onEndTournament,
  onBackToLobby,
  onSendReaction,
}) => {
  const [logOpen, setLogOpen] = useState(false);
  const winnerId = room.activeGame?.winnerId;
  const winner = room.players.find((p) => p.playerId === winnerId);
  const plugin = room.activeGame ? getGamePlugin(room.activeGame.gameId) : undefined;
  const logEntries = room.activeGame?.log ?? [];
  const iWon = winnerId === myPlayerId;
  const accent = winner?.color || '#22D3EE';
  const durationSec = room.activeGame?.startedAt
    ? Math.max(1, Math.round((room.serverTime - room.activeGame.startedAt) / 1000))
    : null;
  const durationLabel =
    durationSec === null
      ? null
      : durationSec >= 60
        ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
        : `${durationSec}s`;

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center px-4 py-8">
      <div
        className="w-full max-w-md glass-panel rounded-3xl p-6 text-center space-y-5 border"
        style={{
          borderColor: `${accent}66`,
          boxShadow: `0 0 48px ${accent}22`,
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <div
            className="h-20 w-20 rounded-3xl flex items-center justify-center text-5xl border-2 shadow-xl"
            style={{
              backgroundColor: `${accent}22`,
              borderColor: `${accent}aa`,
              boxShadow: `0 0 32px ${accent}44`,
            }}
          >
            {winner?.emoji || '🏆'}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300 mt-1">
            <Trophy className="h-3.5 w-3.5" />
            {plugin?.name ?? 'Match'} Complete
          </div>
          <h2 className="text-3xl font-black text-white">
            {room.tournament?.championId
              ? `🏆 ${room.players.find((p) => p.playerId === room.tournament?.championId)?.nickname ?? 'Champion'} Wins Tournament!`
              : iWon
                ? 'You Won!'
                : winner
                  ? `${winner.nickname} Wins!`
                  : 'Game Over'}
          </h2>
          {room.tournament?.active && (
            <div className="text-xs font-bold text-amber-300">
              Tournament Match {room.tournament.history.length}/{room.tournament.totalGames}
            </div>
          )}
          {durationLabel && (
            <div className="text-[11px] font-mono text-slate-400">
              Match time: {durationLabel} · {room.players.length} players
            </div>
          )}
        </div>

        {/* Mini Leaderboard */}
        {room.leaderboard.length > 0 && (
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-2.5 space-y-1 text-left">
            {room.leaderboard.slice(0, 4).map((e, i) => (
              <div key={e.playerId} className="flex items-center justify-between text-xs px-1">
                <span className="truncate" style={{ color: e.color }}>
                  #{i + 1} {e.emoji} {e.nickname}
                </span>
                <span className="font-mono text-[11px] text-slate-300 font-bold">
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
              className="h-10 w-10 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-slate-500 active:scale-90 text-lg flex items-center justify-center transition cursor-pointer"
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
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/60 hover:bg-slate-800 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-cyan-400" />
              View Final Board
            </button>
          )}
          {logEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/60 hover:bg-slate-800 py-2 text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              <ScrollText className="h-3.5 w-3.5 text-cyan-400" />
              Match Log ({logEntries.length})
            </button>
          )}
        </div>

        {isHost ? (
          <div className="space-y-2.5 pt-1">
            {room.tournament?.active && !room.tournament.championId && onNextTournamentGame ? (
              <button
                type="button"
                onClick={onNextTournamentGame}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-amber-400 hover:bg-amber-300 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
              >
                <Trophy className="h-4 w-4" />
                Next Tournament Game ({room.tournament.currentIndex + 2}/{room.tournament.totalGames}) →
              </button>
            ) : (
              <button
                type="button"
                onClick={room.tournament?.championId && onEndTournament ? onEndTournament : onPlayAgain}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                {room.tournament?.championId ? 'Finish Tournament' : 'Play Again'}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 py-3 text-sm font-bold text-slate-200 transition active:scale-[0.98] cursor-pointer"
            >
              <LayoutGrid className="h-4 w-4" />
              Back to Lobby (Switch Game)
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 py-3 text-xs font-semibold text-slate-400">
            Waiting for host to start a rematch or switch games...
          </div>
        )}
      </div>

      <GameLogDrawer
        open={logOpen}
        entries={logEntries}
        onClose={() => setLogOpen(false)}
      />

      <ReactionOverlay reactions={reactions} />
    </div>
  );
};

