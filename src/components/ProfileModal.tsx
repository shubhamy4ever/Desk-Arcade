import React from 'react';
import { Check } from 'lucide-react';
import { AVATAR_EMOJIS, PLAYER_COLORS } from '../engine/colors';
import type { PlayerProfile } from '../types/protocol';
import { ModalShell } from './ModalShell';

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
}) => (
  <ModalShell
    open={open}
    title="Player Profile"
    subtitle="Saved on this device"
    onClose={onClose}
    footer={
      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer"
      >
        Save &amp; Done
      </button>
    }
  >
    <div className="space-y-5">
      {/* Live Avatar Preview + Nickname */}
      <div className="flex items-center gap-3.5 rounded-2xl bg-[#1A1B26] border border-white/[0.08] p-3.5">
        <div
          className="h-14 w-14 rounded-2xl flex items-center justify-center text-3xl shrink-0 border-2"
          style={{
            backgroundColor: `${profile.color}24`,
            borderColor: profile.color,
          }}
        >
          {profile.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-semibold text-[#A3A7C0] mb-1">
            Nickname
          </label>
          <input
            type="text"
            maxLength={18}
            placeholder="Your name..."
            value={profile.nickname}
            onChange={(e) => onUpdateProfile({ nickname: e.target.value })}
            className="w-full rounded-xl bg-[#2E3144] border border-white/[0.1] focus:border-[#FF6B4A] focus:outline-none px-3 py-2 text-sm font-semibold text-white placeholder:text-[#7E829C]"
          />
        </div>
      </div>

      {/* Accent Colour Swatches */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#C6CAE0]">Player Colour</div>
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
                  selected
                    ? 'ring-2 ring-white ring-offset-2 ring-offset-[#242636] scale-105'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: color }}
              >
                {selected && <Check className="h-4 w-4 text-[#1A1B26] stroke-[3]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Avatar Grid */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#C6CAE0]">Avatar</div>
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
                    ? 'border-[#FF6B4A] bg-[#FF6B4A]/20 ring-1 ring-[#FF6B4A]/50'
                    : 'border-white/[0.06] bg-[#1A1B26] hover:border-white/[0.18]'
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  </ModalShell>
);
