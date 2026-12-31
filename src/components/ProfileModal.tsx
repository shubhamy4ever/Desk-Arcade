import React from 'react';
import { Check, X } from 'lucide-react';
import { AVATAR_EMOJIS, PLAYER_COLORS } from '../engine/colors';
import type { PlayerProfile } from '../types/protocol';

interface ProfileModalProps {
  open: boolean;
  profile: PlayerProfile;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  profile,
  onUpdateProfile,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Customize Profile"
    >
      <div
        className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl bg-[#0F1420] border border-white/[0.1] shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Customize Profile</h3>
            <p className="text-xs text-slate-400">Saved locally on this device</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile editor"
            className="h-9 w-9 rounded-xl bg-[#161D2D] border border-white/[0.08] hover:border-white/[0.18] text-slate-300 flex items-center justify-center cursor-pointer transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Avatar Preview + Nickname */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-[#111622] border border-white/[0.07] p-3.5">
          <div
            className="h-14 w-14 rounded-2xl flex items-center justify-center text-3xl shrink-0 border-2"
            style={{
              backgroundColor: `${profile.color}1F`,
              borderColor: profile.color,
            }}
          >
            {profile.emoji}
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Nickname
            </label>
            <input
              type="text"
              maxLength={18}
              placeholder="Your name..."
              value={profile.nickname}
              onChange={(e) => onUpdateProfile({ nickname: e.target.value })}
              className="w-full rounded-xl bg-[#0A0D15] border border-white/[0.1] focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm font-semibold text-white placeholder:text-slate-600"
            />
          </div>
        </div>

        {/* Accent Colour Swatches */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Accent Colour
          </div>
          <div className="grid grid-cols-6 gap-2">
            {PLAYER_COLORS.map((color) => {
              const selected = profile.color.toUpperCase() === color.toUpperCase();
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => onUpdateProfile({ color })}
                  aria-label={`Select color ${color}`}
                  className={`h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                    selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F1420] scale-105' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: color }}
                >
                  {selected && <Check className="h-4 w-4 text-slate-950 stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 18-Emoji Avatar Grid */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Avatar
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {AVATAR_EMOJIS.map((emoji) => {
              const selected = profile.emoji === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onUpdateProfile({ emoji })}
                  className={`h-11 rounded-xl text-xl border transition cursor-pointer ${
                    selected
                      ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-cyan-400/50'
                      : 'border-white/[0.06] bg-[#111622] hover:border-white/[0.16]'
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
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

