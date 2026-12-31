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

  const cupStandings = useMemo(() => {
    if (!room.tournament?.active) return [];
    return [...room.players]
      .map((p) => ({ player: p, pts: room.tournament?.scores[p.playerId] ?? 0 }))
      .sort((a, b) => b.pts - a.pts);
  }, [room.players, room.tournament]);

  // Confetti burst + celebration chime on mount
  useEffect(() => {
    playSfx(iWon || room.tournament?.championId ? 'winFanfare' : 'score');
  }, [iWon, room.tournament?.championId]);

  // Optional 5s auto-advance countdown between Party Cup rounds for Host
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
    <div className="relative min-h-full w-full flex flex-col items-center justify-center px-4 py-8 overflow-hidden">
      {/* HiDPI Confetti Canvas Layer */}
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
        className="relative z-10 w-full max-w-md glass-panel rounded-3xl p-6 text-center space-y-5 border animate-podium-rise"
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
            {room.tournament?.active
              ? `Party Cup · Round ${room.tournament.history.length}/${room.tournament.totalGames}`
              : `${plugin?.name ?? 'Match'} Complete`}
          </div>
          <h2 className="text-3xl font-black text-white">
            {room.tournament?.championId
              ? `👑 ${room.players.find((p) => p.playerId === room.tournament?.championId)?.nickname ?? 'Champion'} Wins the Cup!`
              : iWon
                ? 'You Won!'
                : winner
                  ? `${winner.nickname} Wins!`
                  : 'Game Over'}
          </h2>
          {durationLabel && (
            <div className="text-[11px] font-mono text-slate-400">
              Match time: {durationLabel} · {room.players.length} players
            </div>
          )}
        </div>

        {/* Party Cup Podium Standings (1st: +3, 2nd: +2, 3rd: +1) */}
        {room.tournament?.active && cupStandings.length > 0 && (
          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-1.5 text-left">
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-300 flex items-center justify-between">
              <span>Party Cup Standings</span>
              <span className="font-mono">+3 / +2 / +1</span>
            </div>
            {cupStandings.slice(0, 4).map((entry, idx) => (
              <div key={entry.player.playerId} className="flex items-center justify-between text-xs px-1">
                <span className="font-semibold truncate" style={{ color: entry.player.color }}>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}{' '}
                  {entry.player.emoji} {entry.player.nickname}
                </span>
                <span className="font-mono font-black text-amber-200">{entry.pts} pts</span>
              </div>
            ))}
          </div>
        )}

        {/* Session Leaderboard */}
        {!room.tournament?.active && room.leaderboard.length > 0 && (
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
              Final Board
            </button>
          )}
          {logEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/60 hover:bg-slate-800 py-2 text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              <ScrollText className="h-3.5 w-3.5 text-cyan-400" />
              Log ({logEntries.length})
            </button>
          )}
        </div>

        {isHost ? (
          <div className="space-y-2 pt-1">
            {room.tournament?.active && !room.tournament.championId && onNextTournamentGame ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCupCountdown(null);
                    onNextTournamentGame();
                  }}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-amber-400 hover:bg-amber-300 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  Next Round ({room.tournament.currentIndex + 2}/{room.tournament.totalGames})
                  {cupCountdown !== null && cupCountdown > 0 ? ` · ${cupCountdown}s` : ' →'}
                </button>
                {cupCountdown !== null && (
                  <button
                    type="button"
                    onClick={() => setCupCountdown(null)}
                    className="rounded-2xl border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-300 cursor-pointer"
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
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 transition active:scale-[0.98] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  {room.tournament?.championId ? 'Finish Party Cup' : 'Rematch'}
                </button>
                {!room.tournament?.championId && onSwapTeams && room.players.length >= 2 && (
                  <button
                    type="button"
                    onClick={onSwapTeams}
                    title="Rotate seats/teams and rematch"
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-violet-500/50 bg-violet-500/15 hover:bg-violet-500/25 px-3.5 py-3.5 text-xs font-black text-violet-200 transition cursor-pointer"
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
              className="w-full flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 py-3 text-sm font-bold text-slate-200 transition active:scale-[0.98] cursor-pointer"
            >
              <LayoutGrid className="h-4 w-4" />
              Switch Game (Lobby)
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
        roomCode={room.roomCode}
        gameId={room.activeGame?.gameId}
        onClose={() => setLogOpen(false)}
      />

      <ReactionOverlay reactions={reactions} />
    </div>
  );
};
