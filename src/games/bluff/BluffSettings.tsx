import React from 'react';
import type { GameSettingsProps } from '../types';
import type { BluffConfig } from './logic';

export const BluffSettings: React.FC<GameSettingsProps<BluffConfig>> = ({
  config,
  onChange,
  disabled,
}) => {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
        Table Rules
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2.5 text-xs text-slate-300 space-y-1">
        <div>• 2–4 players: 1 deck (52 cards) · 5–6 players: 2 decks (104 cards)</div>
        <div>• Call Bluff anytime on the latest face-down drop</div>
        <div>• All players pass in a circle → pile auto-burns</div>
      </div>
      <label
        className={`flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-900/60 px-3 py-2.5 text-sm ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span className="text-slate-200">Auto-continue after card reveal</span>
        <input
          type="checkbox"
          disabled={disabled}
          checked={config.autoAdvanceReveal}
          onChange={(e) =>
            onChange({ ...config, autoAdvanceReveal: e.target.checked })
          }
          className="h-4 w-4 accent-rose-500"
        />
      </label>
    </div>
  );
};

