import React from 'react';
import type { GameSettingsProps } from '../types';
import { GRID_DIMENSIONS, type ChainReactionConfig, type GridPreset } from './logic';

export const ChainReactionSettings: React.FC<GameSettingsProps<ChainReactionConfig>> = ({
  config,
  onChange,
  disabled,
}) => {
  const presets: GridPreset[] = ['compact', 'classic', 'large'];

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
        Grid Size
      </div>
      <div className="grid grid-cols-3 gap-2">
        {presets.map((preset) => {
          const info = GRID_DIMENSIONS[preset];
          const active = config.preset === preset;
          return (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...config, preset })}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                  : 'border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-slate-600'
              } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <div className="text-sm font-semibold">{info.label}</div>
              <div className="text-[11px] text-slate-400">{info.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

