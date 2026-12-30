import React from 'react';
import type { GameSettingsProps } from '../types';
import type { BingoPattern, BingoVariant, SchoolBingoConfig } from './logic';

const VARIANTS: Array<{ id: BingoVariant; label: string; desc: string }> = [
  { id: 'classic-5x5', label: 'Classic 5×5', desc: '1–25 · 5 lines B-I-N-G-O' },
  { id: 'quick-3-line', label: 'Quick 3-Line', desc: '5×5 · First to 3 lines' },
  { id: 'anti-bingo', label: 'Anti-Bingo', desc: '5×5 · First to 5 lines loses' },
  { id: 'big-6x6', label: 'Big 6×6', desc: '1–36 · 6 lines to win' },
  { id: 'mega-7x7', label: 'Mega 7×7', desc: '1–49 · 7 lines to win' },
  { id: 'pattern', label: 'Pattern 5×5', desc: 'Match a target shape' },
];

const PATTERNS: Array<{ id: BingoPattern; label: string }> = [
  { id: 'four-corners', label: '4 Corners' },
  { id: 'x-shape', label: 'X-Shape' },
  { id: 'plus', label: 'Plus (+)' },
  { id: 't-shape', label: 'T-Shape' },
  { id: 'blackout', label: 'Blackout' },
];

export const SchoolBingoSettings: React.FC<GameSettingsProps<SchoolBingoConfig>> = ({
  config,
  onChange,
  disabled,
}) => {
  return (
    <div className="space-y-3">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
        Variant
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {VARIANTS.map((v) => {
          const active = config.variant === v.id;
          return (
            <button
              key={v.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...config, variant: v.id })}
              className={`rounded-xl border px-2.5 py-2 text-left transition ${
                active
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                  : 'border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-slate-600'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <div className="text-xs font-bold">{v.label}</div>
              <div className="text-[10px] text-slate-400">{v.desc}</div>
            </button>
          );
        })}
      </div>

      {config.variant === 'pattern' && (
        <div className="flex flex-wrap gap-1.5">
          {PATTERNS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...config, pattern: p.id })}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                config.pattern === p.id
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900/60 text-slate-400'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-1.5 text-xs">
        <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 cursor-pointer">
          <span className="text-slate-200">Chaos Power-Ups (1× Double Call, 1× Swap)</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={config.chaosPowerUps}
            onChange={(e) => onChange({ ...config, chaosPowerUps: e.target.checked })}
            className="accent-amber-400"
          />
        </label>
        <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 cursor-pointer">
          <span className="text-slate-200">Show Rivals&apos; Letters (B-I-N-G)</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={config.showRivalsLetters}
            onChange={(e) => onChange({ ...config, showRivalsLetters: e.target.checked })}
            className="accent-amber-400"
          />
        </label>
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2">
          <span className="text-slate-200">Tiebreaker</span>
          <div className="flex gap-1">
            {(['caller-wins', 'shared-tie'] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...config, tiebreaker: tb })}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold border ${
                  config.tiebreaker === tb
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                {tb === 'caller-wins' ? 'Caller Wins' : 'Shared Tie'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

