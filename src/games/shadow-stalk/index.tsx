import React, { useEffect, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SS_CONFIG,
  createInitialSsState,
  formatSsLog,
  getSsBotMove,
  projectSsForPlayer,
  reduceSs,
  type SsAction,
  type SsConfig,
  type SsMapTheme,
  type SsPublicView,
  type SsState,
} from './logic';

const SsSettings: React.FC<GameSettingsProps<SsConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(
        [
          ['mansion', '🏰 Mansion'],
          ['office', '🏢 Office'],
          ['cyber', '💾 Cyber Lab'],
        ] as Array<[SsMapTheme, string]>
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, theme: id })}
          className={`flex-1 rounded-xl border py-1.5 font-bold ${
            config.theme === id ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-300">Turns Until Dawn</span>
      <div className="flex gap-1">
        {([12, 16, 20] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, maxTurns: t })}
            className={`rounded-lg border px-2.5 py-1 font-bold ${
              config.maxTurns === t ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const PROX_STYLE = {
  hot: { text: '🔥 HOT! Adjacent tile!', cls: 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse' },
  warm: { text: '🌡️ WARM — Hider within 2 tiles', cls: 'border-amber-400 bg-amber-500/20 text-amber-100' },
  cold: { text: '❄️ COLD — Distant shadows', cls: 'border-sky-500/50 bg-sky-500/15 text-sky-200' },
  hidden: { text: '💨 JAMMED — Smoke/Cloak active!', cls: 'border-slate-600 bg-slate-800 text-slate-300' },
};

const SsBoard: React.FC<GameBoardProps<SsPublicView, SsAction>> = ({ view, myPlayerId, dispatch }) => {
  const [sprint, setSprint] = useState(false);
  const me = view.players.find((p) => p.id === myPlayerId);
  const turnOwner = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId && !me?.caught;
  const isSeeker = view.myRole === 'seeker';
  const onVent =
    me && me.r !== null && me.c !== null
      ? view.grid[me.r][me.c] === 'ventA' || view.grid[me.r][me.c] === 'ventB'
      : false;

  useEffect(() => {
    if (!isMyTurn || !me || me.r === null || me.c === null) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const step = !isSeeker && sprint ? 2 : 1;
      const map: Record<string, [number, number]> = {
        ArrowUp: [-step, 0], w: [-step, 0], ArrowDown: [step, 0], s: [step, 0],
        ArrowLeft: [0, -step], a: [0, -step], ArrowRight: [0, step], d: [0, step],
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
    return d >= 1 && d <= (!isSeeker && sprint ? 2 : 1);
  };

  return (
    <div className="flex flex-1 flex-col gap-2.5 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      {/* Turn + Proximity Header */}
      <div
        className={`rounded-3xl p-3 text-center border-2 space-y-1 ${
          isSeeker && view.proximityHint
            ? PROX_STYLE[view.proximityHint].cls
            : isMyTurn
              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
              : 'border-slate-800 bg-slate-900/80 text-slate-200'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest opacity-90">
          <span>{isSeeker ? '🔦 SEEKER' : '👻 HIDER'} · {isMyTurn ? 'YOUR TURN' : `${turnOwner?.nickname ?? '...'}'s turn`}</span>
          <span className="font-mono">
            T{Math.min(view.turn, view.maxTurns)}/{view.maxTurns}
            {isSeeker && isMyTurn ? ` · ${view.seekerStepsLeft} step(s)` : ''}
          </span>
        </div>
        <div className="text-sm font-black">
          {isSeeker && view.proximityHint ? PROX_STYLE[view.proximityHint].text : view.lastBanner}
        </div>
        {(view.blackoutActive || view.bloodhoundActive) && (
          <div className="text-[10px] font-bold uppercase text-amber-300">
            {view.bloodhoundActive ? '🔥 BLOODHOUND: Seeker gets 3 moves!' : '🌑 BLACKOUT: Power flickering!'}
          </div>
        )}
      </div>

      {/* Tactical Map with Glowing Flashlight & Fog of War */}
      <div className="rounded-3xl p-2.5 bg-[#070B12] border border-slate-800 shadow-inner">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${view.size}, minmax(0, 1fr))` }}>
          {view.grid.map((row, r) =>
            row.map((tile, c) => {
              const here = view.players.filter((p) => !p.caught && p.r === r && p.c === c);
              const ripple = view.ripples.find((rp) => rp.r === r && rp.c === c);
              const decoy = !isSeeker ? view.decoys.find((d) => d.r === r && d.c === c) : undefined;
              const movable = canMoveTo(r, c);
              const seeker = view.players.find((p) => p.role === 'seeker');
              const distFromSeeker =
                seeker && seeker.r !== null && seeker.c !== null
                  ? Math.abs(seeker.r - r) + Math.abs(seeker.c - c)
                  : 99;
              const lit = distFromSeeker <= (view.blackoutActive ? 1 : 2);

              const baseBg =
                tile === 'wall'
                  ? 'bg-[#020408] border-slate-900'
                  : tile === 'cover'
                    ? lit ? 'bg-amber-950/60 border-amber-500/40' : 'bg-slate-800/80 border-slate-700/70'
                    : tile === 'ventA' || tile === 'ventB'
                      ? 'bg-cyan-950/80 border-cyan-400/60'
                      : lit
                        ? 'bg-amber-500/12 border-amber-400/35'
                        : isSeeker
                          ? 'bg-slate-950/90 border-slate-900/90'
                          : 'bg-slate-900/70 border-slate-800/80';

              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  disabled={!movable}
                  onClick={() => dispatch({ type: 'MOVE', r, c, sprint })}
                  className={`relative aspect-square rounded-xl border flex items-center justify-center transition ${baseBg} ${
                    movable
                      ? 'ring-2 ring-cyan-400 hover:brightness-125 active:scale-95 cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                      : 'cursor-default'
                  }`}
                >
                  {here.length > 0 ? (
                    <span
                      className={`text-lg leading-none drop-shadow animate-pop-in ${
                        here[0].cloaked || here[0].smoked ? 'opacity-50' : ''
                      }`}
                    >
                      {here[0].role === 'seeker' ? '🔦' : here[0].emoji}
                    </span>
                  ) : decoy ? (
                    <span className="text-base">🎭</span>
                  ) : tile === 'ventA' || tile === 'ventB' ? (
                    <span className="text-sm text-cyan-300">🌀</span>
                  ) : tile === 'cover' ? (
                    <span className="text-xs opacity-60">
                      {view.config.theme === 'office' ? '🪑' : view.config.theme === 'cyber' ? '🖥️' : '📦'}
                    </span>
                  ) : tile === 'wall' ? (
                    <span className="h-2 w-2 rounded-sm bg-slate-800/80" />
                  ) : null}

                  {ripple && (
                    <span
                      className={`absolute inset-0.5 rounded-xl border-2 animate-ping pointer-events-none ${
                        ripple.kind === 'radar'
                          ? 'border-amber-400'
                          : ripple.kind === 'decoy'
                            ? 'border-emerald-400'
                            : 'border-fuchsia-400'
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Skills & Action Bar */}
      {isMyTurn && (
        <div className="grid grid-cols-2 gap-1.5">
          {isSeeker ? (
            <>
              <button
                type="button"
                disabled={(me?.radarLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'RADAR_PING' })}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
              >
                📡 Radar ({me?.radarLeft ?? 0})
              </button>
              <button
                type="button"
                disabled={(me?.listenLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'LISTEN' })}
                className="rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 disabled:bg-slate-800 disabled:text-slate-500 py-2.5 text-xs font-black text-white cursor-pointer"
              >
                👂 Listen ({me?.listenLeft ?? 0})
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'WAIT' })}
                className="col-span-2 rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                End Turn / Stay
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSprint((v) => !v)}
                className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                  sprint ? 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {sprint ? '🏃 Sprint (2 tiles!)' : '🤫 Sneak (Silent)'}
              </button>
              <button
                type="button"
                disabled={(me?.cloakLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'SHADOW_CLOAK' })}
                className="rounded-xl border border-violet-400/50 bg-violet-500/15 disabled:opacity-35 py-2 text-xs font-bold text-violet-200 cursor-pointer"
              >
                👻 Cloak ({me?.cloakLeft ?? 0})
              </button>
              <button
                type="button"
                disabled={(me?.decoysLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'DROP_DECOY' })}
                className="rounded-xl border border-amber-400/50 bg-amber-500/15 disabled:opacity-35 py-2 text-xs font-bold text-amber-200 cursor-pointer"
              >
                🎭 Decoy ({me?.decoysLeft ?? 0})
              </button>
              <button
                type="button"
                disabled={(me?.smokeLeft ?? 0) <= 0}
                onClick={() => dispatch({ type: 'SMOKE_BOMB' })}
                className="rounded-xl border border-slate-500 bg-slate-800 disabled:opacity-35 py-2 text-xs font-bold text-slate-100 cursor-pointer"
              >
                💨 Smoke ({me?.smokeLeft ?? 0})
              </button>
              {onVent && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'USE_VENT' })}
                  className="col-span-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 py-2 text-xs font-black text-slate-950 cursor-pointer"
                >
                  🌀 Teleport Through Vent!
                </button>
              )}
              <button
                type="button"
                onClick={() => dispatch({ type: 'WAIT' })}
                className="col-span-2 rounded-xl border border-slate-700 bg-slate-900 py-1.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Stay Hidden
              </button>
            </>
          )}
        </div>
      )}

      {/* Player Status Strip */}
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

export const shadowStalkPlugin: GamePlugin<SsState, SsPublicView, SsAction, SsConfig> = {
  id: 'shadow-stalk',
  name: 'Shadow Stalk (Tactical Hide & Seek)',
  tagline: 'Turn-based stealth grid — flashlight fog, vents, Cloak, Smoke & Listen!',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Tactical turn-based Hide & Seek on a 7×7 Mansion, Office, or Cyber Lab with glowing flashlight fog-of-war.',
    'Seeker skills: 📡 Radar Ping (2×), 👂 Listen (1×), and 3-move Bloodhound Dash at the end.',
    'Hider skills: 🤫 Sneak, 🏃 Sprint (leaves ripples), 🌀 Vent Warp, 🎭 Decoy, 💨 Smoke Bomb & 👻 Shadow Cloak.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '👻',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_SS_CONFIG,
  createInitialState: (players, config) => createInitialSsState(players, config),
  reduce: (s, a, id) => reduceSs(s, a, id),
  projectForPlayer: projectSsForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: getSsBotMove,
  getAutoMove: getSsBotMove,
  formatLog: (events) => formatSsLog(events),
  renderBoard: SsBoard,
  renderSettings: SsSettings,
};

