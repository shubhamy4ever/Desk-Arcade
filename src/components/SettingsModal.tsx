import React from 'react';
import { Volume2, X } from 'lucide-react';
import { playSfx, playTestSound } from '../audio/sfxEngine';
import type { UserPreferences } from '../network/storage';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsModalProps {
  open: boolean;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  prefs,
  onUpdatePrefs,
  onClose,
}) => {
  if (!open) return null;

  const volumePct = Math.round((prefs.soundVolume ?? 0.7) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div
        className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl bg-[#0F1420] border border-white/[0.1] shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Settings</h3>
            <p className="text-xs text-slate-400">Device audio, haptics &amp; display</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-9 w-9 rounded-xl bg-[#161D2D] border border-white/[0.08] hover:border-white/[0.18] text-slate-300 flex items-center justify-center cursor-pointer transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#111622] border border-white/[0.07] divide-y divide-white/[0.06]">
          <div className="flex items-center justify-between px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-100">Sound Effects</div>
              <div className="text-[11px] text-slate-400">Procedural offline Web Audio cues</div>
            </div>
            <ToggleSwitch
              label="Sound Effects"
              checked={prefs.soundEnabled}
              onChange={(enabled) => {
                onUpdatePrefs({ soundEnabled: enabled });
                if (enabled) playTestSound();
              }}
            />
          </div>

          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Volume2 className="h-4 w-4 text-cyan-300" />
                <span>Volume</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-300 tabular-nums">{volumePct}%</span>
                <button
                  type="button"
                  onClick={() => playSfx('score', true)}
                  className="rounded-lg bg-cyan-500/15 border border-cyan-400/30 hover:bg-cyan-500/25 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 cursor-pointer transition"
                >
                  Test Sound
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              disabled={!prefs.soundEnabled}
              onChange={(e) => onUpdatePrefs({ soundVolume: Number(e.target.value) / 100 })}
              className="w-full h-1.5 rounded-full accent-cyan-400 bg-slate-800 cursor-pointer disabled:opacity-40"
            />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-100">Haptics</div>
              <div className="text-[11px] text-slate-400">Subtle vibration on turns &amp; hits</div>
            </div>
            <ToggleSwitch
              label="Haptics"
              checked={prefs.hapticsEnabled}
              onChange={(v) => onUpdatePrefs({ hapticsEnabled: v })}
            />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-100">Reduced Motion</div>
              <div className="text-[11px] text-slate-400">Minimize screen shake &amp; transitions</div>
            </div>
            <ToggleSwitch
              label="Reduced Motion"
              checked={prefs.reducedMotion}
              onChange={(v) => onUpdatePrefs({ reducedMotion: v })}
            />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-100">FPS Meter</div>
              <div className="text-[11px] text-slate-400">Compact live frame-time overlay</div>
            </div>
            <ToggleSwitch
              label="FPS Meter"
              checked={Boolean(prefs.showFpsMeter)}
              onChange={(v) => onUpdatePrefs({ showFpsMeter: v })}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 py-3 text-sm font-semibold text-slate-950 transition active:scale-[0.99] cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

