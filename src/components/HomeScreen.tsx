import React, { useMemo, useState } from 'react';
import {
  Bot,
  ChevronRight,
  Link2,
  Radio,
  RotateCcw,
  Settings,
  Smartphone,
  X,
} from 'lucide-react';
import { parseHostAddress, type SavedRoomTarget, type UserPreferences } from '../network/storage';
import type { PlayerProfile } from '../types/protocol';
import { ProfileModal } from './ProfileModal';
import { SettingsModal } from './SettingsModal';

interface HomeScreenProps {
  profile: PlayerProfile;
  prefs?: UserPreferences;
  lastRoom: SavedRoomTarget | null;
  isBusy: boolean;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  onUpdatePrefs?: (patch: Partial<UserPreferences>) => void;
  onHost: (profile: PlayerProfile) => void;
  onSolo: (profile: PlayerProfile) => void;
  onPassAndPlay: (profile: PlayerProfile) => void;
  onJoin: (host: string, httpPort: number, wsPort?: number, profile?: PlayerProfile) => void;
  onInvalidAddress: (msg: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  prefs,
  lastRoom,
  isBusy,
  onUpdateProfile,
  onUpdatePrefs,
  onHost,
  onSolo,
  onPassAndPlay,
  onJoin,
  onInvalidAddress,
}) => {
  // Detect when guest opened the page directly from the Host's LAN server (e.g. 192.168.x.x:8080)
  const detectedOriginHost = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const h = window.location.hostname;
    const p = Number(window.location.port) || (window.location.protocol === 'https:' ? 443 : 80);
    if (!h || h === 'localhost' || h === '127.0.0.1' || p === 5173) return null;
    return { host: h, httpPort: p };
  }, []);

  const [joinInput, setJoinInput] = useState<string>(() => {
    if (detectedOriginHost) return `${detectedOriginHost.host}:${detectedOriginHost.httpPort}`;
    if (lastRoom) return `${lastRoom.host}:${lastRoom.httpPort}`;
    return '';
  });
  const [joinOpen, setJoinOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const ensureName = (): PlayerProfile => {
    const clean = profile.nickname.trim().slice(0, 18);
    if (!clean) {
      const fallback = `Player ${profile.playerId.slice(-2).toUpperCase()}`;
      const next = { ...profile, nickname: fallback };
      onUpdateProfile({ nickname: fallback });
      return next;
    }
    return { ...profile, nickname: clean };
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseHostAddress(joinInput);
    if (!parsed) {
      onInvalidAddress('Enter a valid IP:Port (for example 192.168.43.1:8080).');
      return;
    }
    setJoinOpen(false);
    onJoin(parsed.host, parsed.httpPort, undefined, ensureName());
  };

  const displayName = profile.nickname.trim() || 'Player';

  return (
    <div className="ambient-obsidian min-h-full w-full flex flex-col safe-area-pad">
      <div className="flex-1 w-full max-w-[460px] mx-auto px-4 py-6 flex flex-col justify-between gap-6">
        {/* Minimal Top Utility Row */}
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#111622] border border-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Offline LAN
          </div>
          {prefs && onUpdatePrefs && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="h-10 w-10 rounded-xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          )}
        </div>

        {/* Main Centered Content */}
        <div className="space-y-5 my-auto">
          {/* Clean Brand Hero */}
          <div className="flex flex-col items-center text-center gap-3 pb-1">
            <img
              src="/icon-192.png"
              alt="Desk Arcade"
              className="h-14 w-14 rounded-2xl border border-white/[0.1] shadow-xl"
            />
            <div className="space-y-1">
              <h1 className="text-[28px] font-bold tracking-tight text-white leading-tight">
                Desk Arcade
              </h1>
              <p className="text-[13px] text-slate-400">
                Offline LAN &amp; Pass-and-Play Party Hub
              </p>
            </div>
          </div>

          {/* Compact Profile Strip (64px) */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full h-16 rounded-2xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] px-3.5 flex items-center justify-between gap-3 transition active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="h-10 w-10 rounded-full flex items-center justify-center text-xl shrink-0 ring-2"
                style={{
                  backgroundColor: `${profile.color}1F`,
                  borderColor: profile.color,
                  boxShadow: `0 0 0 2px ${profile.color}88`,
                }}
              >
                {profile.emoji}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm font-semibold text-white truncate">
                  {displayName}
                </span>
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: profile.color }}
                />
              </div>
            </div>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-300 shrink-0">
              Customize
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </span>
          </button>

          {/* Prominent Primary Gradient CTA when live Host room is detected */}
          {detectedOriginHost && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onJoin(
                  detectedOriginHost.host,
                  detectedOriginHost.httpPort,
                  undefined,
                  ensureName()
                )
              }
              className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 active:scale-[0.99] py-3.5 px-4 text-slate-950 transition cursor-pointer disabled:opacity-60 flex flex-col items-center justify-center gap-0.5"
            >
              <span className="text-sm font-semibold">Join Live Room</span>
              <span className="text-[11px] font-mono opacity-80">
                {detectedOriginHost.host}:{detectedOriginHost.httpPort}
              </span>
            </button>
          )}

          {/* 2×2 Mode Bento Grid — calm dark elevated surfaces, single-accent hierarchy */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onHost(ensureName())}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] active:scale-[0.98] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-10 w-10 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center">
                <Radio className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[14px] font-semibold text-white">Host LAN Room</div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  Create room &amp; QR code
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setJoinOpen(true)}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] active:scale-[0.98] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-10 w-10 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center">
                <Link2 className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[14px] font-semibold text-white">Join by IP</div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  Enter host IP:Port
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onPassAndPlay(ensureName())}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] active:scale-[0.98] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[14px] font-semibold text-white">Pass &amp; Play</div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  Play on 1 device
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onSolo(ensureName())}
              className="rounded-2xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] active:scale-[0.98] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-10 w-10 rounded-xl bg-violet-500/15 text-violet-300 flex items-center justify-center">
                <Bot className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[14px] font-semibold text-white">Solo vs Bots</div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  Instant offline match
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Minimal Footer */}
        <div className="text-center text-[11px] text-slate-500">
          Zero internet · Zero accounts · Local Wi-Fi or Hotspot
        </div>
      </div>

      {/* Progressive-Disclosure Join Room Modal */}
      {joinOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 animate-fade-in"
          onClick={() => setJoinOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Join Room by IP"
        >
          <form
            onSubmit={handleJoinSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl bg-[#0F1420] border border-white/[0.1] shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-up"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">Join by IP</h3>
                <p className="text-xs text-slate-400">Type the address shown on the Host QR</p>
              </div>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                aria-label="Close join modal"
                className="h-9 w-9 rounded-xl bg-[#161D2D] border border-white/[0.08] hover:border-white/[0.18] text-slate-300 flex items-center justify-center cursor-pointer transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Host IP Address &amp; Port
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  placeholder="192.168.43.1:8080"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  className="flex-1 rounded-xl bg-[#0A0D15] border border-white/[0.1] focus:border-cyan-400 focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-600"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 text-slate-950 px-5 py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {isBusy ? '...' : 'Go'}
                </button>
              </div>
            </div>

            {lastRoom && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setJoinOpen(false);
                  onJoin(lastRoom.host, lastRoom.httpPort, lastRoom.wsPort, ensureName());
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#111622] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#161C2C] py-2.5 text-xs font-medium text-slate-200 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-cyan-300" />
                Quick Reconnect: <span className="font-mono text-white">{lastRoom.host}:{lastRoom.httpPort}</span>
              </button>
            )}
          </form>
        </div>
      )}

      {/* Profile Bottom Sheet / Modal */}
      <ProfileModal
        open={profileOpen}
        profile={profile}
        onUpdateProfile={onUpdateProfile}
        onClose={() => setProfileOpen(false)}
      />

      {/* Settings Bottom Sheet / Modal */}
      {prefs && onUpdatePrefs && (
        <SettingsModal
          open={settingsOpen}
          prefs={prefs}
          onUpdatePrefs={onUpdatePrefs}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};
