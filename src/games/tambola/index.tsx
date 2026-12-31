import React, { useEffect } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_TAMBOLA_CONFIG,
  createInitialTambolaState,
  projectTambola,
  reduceTambola,
  type TambolaAction,
  type TambolaClaim,
  type TambolaConfig,
  type TambolaState,
} from './logic';

const TambolaSettings: React.FC<GameSettingsProps<TambolaConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-slate-300">Auto-Call Speed</span>
    <div className="flex gap-1">
      {([0, 3, 5] as const).map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ speedSec: s })}
          className={`rounded-lg border px-2.5 py-1 font-bold ${config.speedSec === s ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
            }`}
        >
          {s === 0 ? 'Manual' : `${s}s`}
        </button>
      ))}
    </div>
  </div>
);

const CLAIMS: Array<{ id: TambolaClaim; label: string }> = [
  { id: 'early-5', label: 'Early 5' },
  { id: 'top-line', label: 'Top Line' },
  { id: 'mid-line', label: 'Mid Line' },
  { id: 'bot-line', label: 'Bot Line' },
  { id: 'full-house', label: 'Full House' },
];

const TambolaBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectTambola>, TambolaAction>
> = ({ view, isHost, dispatch }) => {
  const calledSet = new Set(view.called);
  const lastNum = view.called[view.called.length - 1] ?? null;

  // Optional auto-call interval on Host
  useEffect(() => {
    if (!isHost || view.config.speedSec <= 0 || view.winnerId || view.remaining <= 0) return;
    const id = setInterval(() => {
      dispatch({ type: 'CALL_NEXT' });
    }, view.config.speedSec * 1000);
    return () => clearInterval(id);
  }, [isHost, view.config.speedSec, view.winnerId, view.remaining, dispatch]);

  // Space shortcut for Host to call next number in manual mode
  useEffect(() => {
    if (!isHost || view.winnerId || view.remaining <= 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'CALL_NEXT' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isHost, view.winnerId, view.remaining, dispatch]);

  const recentCalled = view.called.slice(-6, -1).reverse();

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-xl mx-auto px-3 pb-4">
      {/* BIG Hero Called Number */}
      <div className="glass-panel rounded-3xl p-4 flex items-center justify-between gap-3 border border-cyan-500/35">
        <div className="space-y-1 min-w-0">
          <div className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
            Number Called ({view.called.length}/90)
          </div>
          <div className="text-xs font-semibold text-amber-200 truncate">{view.lastBanner}</div>
          {recentCalled.length > 0 && (
            <div className="flex items-center gap-1 pt-1 flex-wrap">
              <span className="text-[10px] text-slate-500">Prev:</span>
              {recentCalled.map((n) => (
                <span key={n} className="rounded-lg bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-300">
                  {n}
                </span>
              ))}
            </div>
          )}
        </div>
        <div
          key={`tam_num_${lastNum ?? 'none'}`}
          className="h-20 w-20 rounded-3xl bg-cyan-500/20 border-2 border-cyan-400 shadow-[0_0_28px_rgba(34,211,238,0.3)] flex items-center justify-center text-4xl font-black text-cyan-100 shrink-0 font-mono animate-pop-in"
        >
          {lastNum ?? '—'}
        </div>
      </div>

      {/* 3x9 Ticket */}
      <div className="glass-panel rounded-2xl p-2 space-y-1">
        {view.myTicket.map((row, r) => (
          <div key={r} className="grid grid-cols-9 gap-1">
            {row.map((num, c) => {
              const hit = num !== null && calledSet.has(num);
              return (
                <div
                  key={`${r},${c}`}
                  className={`aspect-square rounded-lg border flex items-center justify-center text-xs font-black ${num === null
                    ? 'bg-slate-950/40 border-slate-900'
                    : hit
                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 line-through'
                      : 'bg-slate-900/80 border-slate-700 text-white'
                    }`}
                >
                  {num ?? ''}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Claim Buttons */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {CLAIMS.map((cl) => {
          const claimedBy = view.claims[cl.id];
          const winnerName = claimedBy ? view.players.find((p) => p.id === claimedBy)?.nickname : null;
          return (
            <button
              key={cl.id}
              type="button"
              disabled={Boolean(claimedBy)}
              onClick={() => dispatch({ type: 'CLAIM', claim: cl.id })}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${claimedBy
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 opacity-75'
                : 'border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 cursor-pointer'
                }`}
            >
              {cl.label} {winnerName ? `✓ ${winnerName}` : ''}
            </button>
          );
        })}
      </div>

      {isHost && !view.winnerId && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'CALL_NEXT' })}
          className="w-full rounded-2xl bg-cyan-400 hover:bg-cyan-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
        >
          Call Next Number ({view.remaining} left)
        </button>
      )}
    </div>
  );
};

export const tambolaPlugin: GamePlugin<
  TambolaState,
  ReturnType<typeof projectTambola>,
  TambolaAction,
  TambolaConfig
> = {
  id: 'tambola',
  name: 'Tambola / Housie',
  tagline: '3×9 tickets (1–90), live auto/manual caller & instant bogey checks',
  category: 'board',
  playStyle: 'silent',
  rulesSummary: [
    'Every player gets a valid 3×9 ticket with 15 numbers (5 per row).',
    'Claim Early 5, Top/Mid/Bot Line, or Full House — Host validates instantly.',
    'False claims trigger a bogey rejection.',
  ],
  minPlayers: 2,
  maxPlayers: 12,
  icon: '🎟️',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_TAMBOLA_CONFIG,
  createInitialState: createInitialTambolaState,
  reduce: (s, a, id) => reduceTambola(s, a, id),
  projectForPlayer: projectTambola,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const me = s.players.find((p) => p.id === botId);
    if (!me) return null;
    const calledSet = new Set(s.called);
    const allMarked = me.ticket.flat().filter((v) => v !== null && calledSet.has(v!)).length;
    const rowDone = (r: number) => me.ticket[r].filter((v) => v !== null).every((v) => calledSet.has(v!));
    if (!s.claims['full-house'] && allMarked === 15) return { type: 'CLAIM', claim: 'full-house' };
    if (!s.claims['top-line'] && rowDone(0)) return { type: 'CLAIM', claim: 'top-line' };
    if (!s.claims['mid-line'] && rowDone(1)) return { type: 'CLAIM', claim: 'mid-line' };
    if (!s.claims['bot-line'] && rowDone(2)) return { type: 'CLAIM', claim: 'bot-line' };
    if (!s.claims['early-5'] && allMarked >= 5) return { type: 'CLAIM', claim: 'early-5' };
    if (s.players[0]?.id === botId && s.pool.length > 0) return { type: 'CALL_NEXT' };
    return null;
  },
  getAutoMove: (s) => (!s.winnerId && s.pool.length > 0 ? { type: 'CALL_NEXT' } : null),
  renderBoard: TambolaBoard,
  renderSettings: TambolaSettings,
};
