import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_HS_CONFIG,
  HS_SCENES,
  createInitialHsState,
  formatHsLog,
  getHsBotMove,
  projectHsForPlayer,
  reduceHs,
  type HsAction,
  type HsConfig,
  type HsPublicView,
  type HsState,
  type HsTheme,
} from './logic';

const HsSettings: React.FC<GameSettingsProps<HsConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(['house', 'office', 'school'] as HsTheme[]).map((theme) => (
        <button
          key={theme}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, theme })}
          className={`flex-1 rounded-xl border py-1.5 font-bold capitalize ${
            config.theme === theme
              ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {HS_SCENES[theme].name}
        </button>
      ))}
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300">Total Rounds</span>
      <div className="flex gap-1">
        {([2, 4, 6] as const).map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, rounds: r })}
            className={`rounded-lg border px-2.5 py-1 font-bold ${
              config.rounds === r
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {r} rounds
          </button>
        ))}
      </div>
    </div>
  </div>
);

const HsBoard: React.FC<GameBoardProps<HsPublicView, HsAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [decoyMode, setDecoyMode] = useState(false);
  const isSeeker = view.myRole === 'seeker';
  const isHiding = view.phase === 'hide';
  const isSeeking = view.phase === 'seek';
  const seeker = view.players.find((p) => p.id === view.seekerId);

  const handleSpotTap = (spotId: string) => {
    if (isHiding && !isSeeker) {
      if (decoyMode) {
        dispatch({ type: 'DECOY', spotId });
        setDecoyMode(false);
      } else {
        dispatch({ type: 'HIDE', spotId });
      }
      return;
    }
    if (isSeeking && isSeeker && !view.revealedSpots[spotId]) {
      dispatch({ type: 'CHECK_SPOT', spotId });
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      {/* Big Clear Role & Phase Banner */}
      <div
        className={`rounded-3xl p-4 text-center border-2 space-y-1 ${
          isSeeker
            ? 'border-rose-400/70 bg-rose-500/15 text-rose-100'
            : 'border-emerald-400/60 bg-emerald-500/12 text-emerald-100'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest opacity-85">
          <span>{isSeeker ? '🔦 SEEKER' : '🙈 HIDER'}</span>
          <span className="font-mono">
            Round {view.round}/{view.maxRounds}
            {isSeeking ? ` · ${view.checksLeft} checks left` : ''}
          </span>
        </div>
        <div className="text-lg font-black text-white">
          {view.phase === 'hide'
            ? isSeeker
              ? 'Everyone is hiding...'
              : decoyMode
                ? 'Tap a DIFFERENT spot to plant a Decoy!'
                : view.mySpotId
                  ? 'Locked! Optional: plant a Decoy!'
                  : 'Tap where you want to HIDE!'
            : view.phase === 'seek'
              ? isSeeker
                ? `Check ${view.checksLeft} hiding spot(s)!`
                : `Stay quiet! ${seeker?.nickname ?? 'Seeker'} is checking...`
              : view.lastBanner}
        </div>
        {(view.phase === 'hide' || view.phase === 'seek') && (
          <div className="text-xs opacity-90">{view.lastBanner}</div>
        )}
      </div>

      {/* Decoy Mode Toggle for Hiders */}
      {isHiding && !isSeeker && view.mySpotId && (
        <button
          type="button"
          onClick={() => setDecoyMode((v) => !v)}
          className={`w-full rounded-2xl border py-2 text-xs font-bold cursor-pointer transition ${
            decoyMode
              ? 'border-amber-400 bg-amber-500/25 text-amber-100'
              : 'border-slate-700 bg-slate-900/80 text-amber-300'
          }`}
        >
          {decoyMode
            ? 'Cancel Decoy Mode'
            : view.myDecoySpotId
              ? '🎭 Decoy Planted — tap to move it'
              : '🎭 Plant a Fake Decoy Speaker (Optional)'}
        </button>
      )}

      {/* 6 BIG Crystal-Clear Hiding Spots */}
      <div className="grid grid-cols-2 gap-2.5">
        {view.spots.map((spot) => {
          const rev = view.revealedSpots[spot.id];
          const isMySpot = view.mySpotId === spot.id;
          const isMyDecoy = view.myDecoySpotId === spot.id;
          const revealedHiders = (view.phase === 'round-over' || view.phase === 'finished')
            ? view.players.filter((p) => p.role === 'hider' && p.spotId === spot.id)
            : [];
          const clickable =
            (isHiding && !isSeeker) ||
            (isSeeking && isSeeker && !rev);

          const cardStyle = rev
            ? rev.outcome === 'caught'
              ? 'border-rose-400 bg-rose-500/25 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
              : rev.outcome === 'decoy'
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-slate-700 bg-slate-900/45 opacity-70'
            : isMySpot
              ? 'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/50'
              : isMyDecoy
                ? 'border-amber-400 bg-amber-500/15'
                : clickable
                  ? 'border-slate-700 bg-slate-900/85 hover:border-cyan-400 active:scale-[0.97] cursor-pointer'
                  : 'border-slate-800 bg-slate-900/60';

          return (
            <button
              key={spot.id}
              type="button"
              disabled={!clickable}
              onClick={() => handleSpotTap(spot.id)}
              className={`rounded-3xl border-2 p-4 flex flex-col items-center justify-center gap-1.5 min-h-[118px] transition animate-pop-in ${cardStyle}`}
            >
              <span className="text-4xl leading-none">
                {rev?.outcome === 'caught'
                  ? '🚨'
                  : rev?.outcome === 'decoy'
                    ? '🎭'
                    : rev?.outcome === 'empty'
                      ? '💨'
                      : spot.emoji}
              </span>
              <span className="text-sm font-black text-white">{spot.label}</span>
              {rev ? (
                <span className="text-[11px] font-bold text-slate-200">
                  {rev.outcome === 'caught'
                    ? `Found: ${rev.foundNames.join(', ')}`
                    : rev.outcome === 'decoy'
                      ? 'Fake Decoy!'
                      : 'Empty'}
                </span>
              ) : isMySpot ? (
                <span className="text-[10px] font-black uppercase text-emerald-300">
                  ✓ You&apos;re Here
                </span>
              ) : isMyDecoy ? (
                <span className="text-[10px] font-black uppercase text-amber-300">
                  🎭 Your Decoy
                </span>
              ) : (
                clickable && (
                  <span className="text-[10px] font-semibold uppercase text-cyan-300">
                    {isSeeking ? 'Tap to Check' : decoyMode ? 'Place Decoy' : 'Hide Here'}
                  </span>
                )
              )}

              {revealedHiders.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1 mt-0.5">
                  {revealedHiders.map((h) => (
                    <span key={h.id} className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black/45" style={{ color: h.color }}>
                      {h.emoji} {h.nickname}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Players & Scoreboard */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              p.caught
                ? 'border-rose-500/40 bg-rose-950/40 text-rose-200 line-through'
                : p.id === view.seekerId
                  ? 'border-rose-400/70 bg-rose-500/15 text-rose-100'
                  : p.locked
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300'
            }`}
          >
            {p.role === 'seeker' ? '🔦' : p.emoji} {p.nickname}: <span className="font-mono font-bold text-white">{p.score}</span>
            {p.role === 'hider' && isHiding && p.locked ? ' ✓' : ''}
            {p.id === myPlayerId ? ' (You)' : ''}
          </div>
        ))}
      </div>

      {view.phase === 'round-over' && isHost && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_ROUND' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3.5 text-sm font-black text-slate-950 cursor-pointer"
        >
          Next Round (Rotate Seeker)
        </button>
      )}
    </div>
  );
};

export const hideAndSeekPlugin: GamePlugin<HsState, HsPublicView, HsAction, HsConfig> = {
  id: 'hide-and-seek',
  name: 'Hide & Seek',
  tagline: 'Pick 1 of 6 hiding spots, plant Decoys & outsmart the Seeker!',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Simultaneous HIDE: every Hider secretly picks 1 of 6 hiding spots (plus an optional fake 🎭 Decoy!).',
    'SEEK: Seeker flips spots open to find Hiders (+100 pts each). Decoys waste a check & score +40 pts!',
    'Surviving Hiders earn +50 pts. Seeker rotates each round — highest score wins!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🔦',
  accentColor: '#E879F9',
  defaultConfig: DEFAULT_HS_CONFIG,
  createInitialState: (players, config) => createInitialHsState(players, config),
  reduce: (s, a, id) => reduceHs(s, a, id),
  projectForPlayer: projectHsForPlayer,
  getWinnerId: (s) => s.winnerId,
  getBotMove: getHsBotMove,
  getAutoMove: getHsBotMove,
  formatLog: (events) => formatHsLog(events),
  renderBoard: HsBoard,
  renderSettings: HsSettings,
};
