import React from 'react';
import { Settings, Volume2 } from 'lucide-react';
import { playSfx, playTestSound } from '../audio/sfxEngine';
import type { UserPreferences } from '../network/storage';
import { ModalShell } from './ModalShell';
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
  const volumePct = Math.round((prefs.soundVolume ?? 0.7) * 100);

  return (
    <ModalShell
      open={open}
      title="Settings"
      subtitle="Audio, haptics & display preferences"
      icon={
        <div className="h-10 w-10 rounded-xl bg-[#2E3144] text-[#F5F6FA] flex items-center justify-center">
          <Settings className="h-5 w-5" />
        </div>
      }
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer"
        >
          Done
        </button>
      }
    >
      <div className="rounded-2xl bg-[#1A1B26] border border-white/[0.08] divide-y divide-white/[0.06]">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-[#F5F6FA]">Sound Effects</div>
            <div className="text-[11px] text-[#A3A7C0]">Offline synthesized audio cues</div>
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
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E2E4F0]">
              <Volume2 className="h-4 w-4 text-[#FF6B4A]" />
              <span>Volume</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-[#D7DAE8] tabular-nums">{volumePct}%</span>
              <button
                type="button"
                onClick={() => playSfx('score', true)}
                className="rounded-lg bg-[#2E3144] border border-white/[0.1] hover:bg-[#3A3E56] px-2.5 py-1 text-[11px] font-semibold text-[#F5F6FA] cursor-pointer transition"
              >
                Test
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
            className="w-full h-2 rounded-full accent-[#FF6B4A] bg-[#2E3144] cursor-pointer disabled:opacity-40"
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-[#F5F6FA]">Haptics</div>
            <div className="text-[11px] text-[#A3A7C0]">Subtle buzz on turns and hits</div>
          </div>
          <ToggleSwitch
            label="Haptics"
            checked={prefs.hapticsEnabled}
            onChange={(v) => onUpdatePrefs({ hapticsEnabled: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-[#F5F6FA]">Reduced Motion</div>
            <div className="text-[11px] text-[#A3A7C0]">Calmer screen shake &amp; transitions</div>
          </div>
          <ToggleSwitch
            label="Reduced Motion"
            checked={prefs.reducedMotion}
            onChange={(v) => onUpdatePrefs({ reducedMotion: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-[#F5F6FA]">FPS Meter</div>
            <div className="text-[11px] text-[#A3A7C0]">Show live frame-time badge</div>
          </div>
          <ToggleSwitch
            label="FPS Meter"
            checked={Boolean(prefs.showFpsMeter)}
            onChange={(v) => onUpdatePrefs({ showFpsMeter: v })}
          />
        </div>
      </div>
    </ModalShell>
  );
};
