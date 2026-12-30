import React, { useEffect, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  SAFE_DEFAULT_HS_CONFIG,
  createInitialHsState,
  formatHsLog,
  getHsBotMove,
  projectHsForPlayer,
  reduceHs,
  type HsAction,
  type HsConfig,
  type HsMapTheme,
  type HsPublicView,
  type HsState,
} from './logic';

const HsSettings: React.FC<GameSettingsProps<HsConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(
        [
          ['mansion', '🏰 Mansion'],
          ['office', '🏢 Office'],
          ['cyber', '💾 Cyber Lab'],
        ] as Array<[HsMapTheme, string]>
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, theme: id })}
          className={`flex-1 rounded-xl border py-1.5 font-bold ${
            config.theme === id
              ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300">Rounds until Dawn</span>
      <div className="flex gap-1">
        {([12, 16, 20] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, maxTurns: t })}
            className={`rounded-lg border px-2.5 py-1 font-bold ${
              config.maxTurns === t
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const PROXIMITY_META = {
  hot: { label: '🔥 HOT! Right next to you!', cls: 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse' },
  warm: { label: '🌡️ WARM — Hider within 2 tiles', cls: 'border-amber-400 bg-amber-500/20 text-amber-100' },
  cold: { label: '❄️ COLD — Far from hiders', cls: 'border-sky-400/50 bg-sky-500/15 text-sky-200' },
  hidden: { label: '💨 JAMMED — Smoke hiding signals!', cls: 'border-slate-600 bg-slate-800/80 text-slate-300' },
};

const HsBoard: React.FC<GameBoardProps<HsPublicView, HsAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [sprint, setSprint] = useState(false);
  const me = view.players.find((p) => p.id === myPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId && !me?.caught;
  const isSeeker = view.myRole === 'seeker';
  const onVent =
    me && me.r !== null && me.c !== null
      ? view.grid[me.r][me.c] === 'ventA' || view.grid[me.r][me.c] === 'ventB'
      : false;

  // WASD / Arrow Keys movement
  useEffect(() => {
    if (!isMyTurn || !me || me.r === null || me.c === null) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const step = !isSeeker && sprint ? 2 : 1;
      const map: Record<string, [number, number]> = {
        ArrowUp: [-step, 0],
        w: [-step, 0],
        ArrowDown: [step, 0],
        s: [step, 0],
        ArrowLeft: [0, -step],
        a: [0, -step],
        ArrowRight: [0, step],
        d: [0, step],
      };
      const delta = map[e.key];
      if (delta) {
        e.preventDefault();
        dispatch({ type: 'MOVE', r: me.r! + delta[0], c: me.c! + delta[1], sprint });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMyTurn, me, isSeeker, sprint, dispatch]);

  const canMoveTo = (r: number, c: number) => {
    if (!isMyTurn || !me || me.r === null || me.c === null) return false;
    if (view.grid[r][c] === 'wall') return false;
    const d = Math.abs(me.r - r) + Math.abs(me.c - c);
    const maxD = !isSeeker && sprint ? 2 : 1;
    return d >= 1 && d <= maxD;
  };

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      {/* Priority Role + Proximity Banner */}
      <div
        className={`rounded-3xl p-3 text-center border-2 space-y-1 ${
          isSeeker && view.proximityHint
            ? PROXIMITY_META[view.proximityHint].cls
            : isSeeker
              ? 'border-rose-400/60 bg-rose-500/15 text-rose-100'
              : 'border-emerald-400/50 bg-emerald-500/12 text-emerald-100'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest opacity-90">
          <span>{isSeeker ? '🔦 You are SEEKER' : '🤫 You are HIDER'}</span>
          <span className="font-mono">
            Turn {Math.min(view.turn, view.maxTurns)}/{view.maxTurns}
            {isSeeker && isMyTurn ? ` · ${view.seekerStepsLeft} steps` : ''}
          </span>
        </div>
        <div className="text-sm font-black">
          {isSeeker && view.proximityHint
            ? PROXIMITY_META[view.proximityHint].label
            : view.lastBanner}
        </div>
        {(view.blackoutActive || view.bloodhoundActive) && (
          <div className="text-[10px] font-bold uppercase text-amber-300">
            {view.bloodhoundActive ? '🔥 BLOODHOUND DASH: Seeker gets 3 moves!' : '🌑 BLACKOUT: Lights flickering!'}
          </div>
        )}
      </div>

      {/* Interactive 7x7 Neon Map */}
      <div className="glass-panel rounded-3xl p-2">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${view.size}, minmax(0, 1fr))` }}
        >
          {view.grid.map((row, r) =>
            row.map((tile, c) => {
              const playersHere = view.players.filter((p) => !p.caught && p.r === r && p.c === c);
              const ripple = view.ripples.find((rp) => rp.r === r && rp.c === c);
              const decoy = !isSeeker ? view.decoys.find((d) => d.r === r && d.c === c) : undefined;
              const movable = canMoveTo(r, c);
              const inFlashlight =
                isSeeker &&
                me &&
                me.r !== null &&
                me.c !== null &&
                Math.abs(me.r - r) + Math.abs(me.c - c) <= 1;

              const bgClass =
                tile === 'wall'
                  ? 'bg-slate-950 border-slate-900'
                  : tile === 'cover'
                    ? 'bg-slate-800/90 border-slate-700'
                    : tile === 'ventA' || tile === 'ventB'
                      ? 'bg-cyan-950/60 border-cyan-500/40'
                      : 'bg-slate-900/55 border-slate-800/70';

              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!movable}
                  onClick={() => dispatch({ type: 'MOVE', r, c, sprint })}
                  className={`relative aspect-square rounded-xl border flex items-center justify-center text-sm transition ${bgClass} ${
                    movable
                      ? 'ring-2 ring-cyan-400/70 hover:brightness-125 active:scale-95 cursor-pointer'
                      : 'cursor-default'
                  } ${inFlashlight ? 'shadow-[inset_0_0_14px_rgba(251,191,36,0.28)]' : ''}`}
                >
                  {/* Tile icon */}
                  {playersHere.length > 0 ? (
                    <span className="text-lg leading-none drop-shadow animate-pop-in">
                      {playersHere[0].role === 'seeker' ? '🔦' : playersHere[0].emoji}
                    </span>
                  ) : decoy ? (
                    <span className="text-base opacity-80">🎭</span>
                  ) : tile === 'ventA' || tile === 'ventB' ? (
                    <span className="text-xs opacity-80">🌀</span>
                  ) : tile === 'cover' ? (
                    <span className="text-[11px] opacity-45">
                      {view.config.theme === 'office' ? '🪑' : view.config.theme === 'cyber' ? '🖥️' : '📦'}
                    </span>
                  ) : null}

                  {/* Sonar / Noise Ripple */}
                  {ripple && (
                    <span
                      className={`absolute inset-0.5 rounded-xl border-2 animate-ping pointer-events-none ${
                        ripple.kind === 'radar'
                          ? 'border-amber-400/80'
                          : 'border-fuchsia-400/70'
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Gadgets & Action Bar */}
      {isMyTurn && (
        <div className="flex flex-wrap gap-1.5">
          {isSeeker ? (
            <button
              type="button"
              disabled={(me?.radarLeft ?? 0) <= 0}
              onClick={() => dispatch({ type: 'RADAR_PING' })}
              className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
            >
              📡 Radar ({me?.radarLeft ?? 0})
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSprint((v) => !v)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                  sprint
                    ? 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {sprint ? '🏃 Sprint ON (Noisy)' : '🤫 Sneak'}
              </button>
              <button
                type="button"
                disabled={(me?.decoysLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'DROP_DECOY' })}
                className="flex-1 rounded-xl border border-amber-400/50 bg-amber-500/15 disabled:opacity-35 py-2 text-xs font-bold text-amber-200 cursor-pointer"
              >
                🎭 Decoy ({me?.decoysLeft ?? 0})
              </button>
              <button
                type="button"
                disabled={(me?.smokeLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'SMOKE_BOMB' })}
                className="flex-1 rounded-xl border border-slate-500 bg-slate-800 disabled:opacity-35 py-2 text-xs font-bold text-slate-100 cursor-pointer"
              >
                💨 Smoke ({me?.smokeLeft ?? 0})
              </button>
              {onVent && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'USE_VENT' })}
                  className="w-full rounded-xl bg-cyan-400 hover:bg-cyan-300 py-2 text-xs font-black text-slate-950 cursor-pointer"
                >
                  🌀 Teleport Through Vent!
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => dispatch({ type: 'WAIT' })}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 cursor-pointer"
          >
            Stay
          </button>
        </div>
      )}

      {/* Alive / Caught Status Strip */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              p.caught
                ? 'opacity-40 line-through border-rose-500/40 bg-rose-950/30'
                : view.currentTurnPlayerId === p.id
                  ? 'bg-slate-800'
                  : 'border-slate-800 bg-slate-900/60'
            }`}
            style={{ borderColor: !p.caught && view.currentTurnPlayerId === p.id ? p.color : undefined, color: p.color }}
          >
            {p.role === 'seeker' ? '🔦' : p.caught ? '🚨' : p.emoji} {p.nickname} · {p.score}
          </div>
        ))}
      </div>
    </div>
  );
};

export const hideAndSeekPlugin: GamePlugin<
  HsState,
  HsPublicView,
  HsAction,
  HsConfig
> = {
  id: 'hide-and-seek',
  name: 'Neon Hide & Seek',
  tagline: 'Flashlight radar, secret vents, smoke bombs & hologram decoys!',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    '1 Seeker hunts Hiders across a 7×7 Mansion/Office/Cyber Lab.',
    'Seeker gets Hot/Warm/Cold radar, 2× Radar Pings & 2 steps/turn (3 in Bloodhound Dash!).',
    'Hiders stay invisible outside flashlight range — use Vents (🌀), Smoke Bombs (💨), and Hologram Decoys (🎭)!',
    'Sprinting moves 2 tiles but leaves glowing footstep ripples for the Seeker.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🔦',
  accentColor: '#E879F9',
  defaultConfig: SAFE_DEFAULT_HS_CONFIG,
  createInitialState: (players, config) => createInitialHsState(players, config),
  reduce: (s, a, id) => reduceHs(s, a, id),
  projectForPlayer: projectHsForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: getHsBotMove,
  getAutoMove: getHsBotMove,
  formatLog: (events) => formatHsLog(events),
  renderBoard: HsBoard,
  renderSettings: HsSettings,
};

