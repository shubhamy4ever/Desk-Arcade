import React, { useMemo, useState } from 'react';
import {
  Bot,
  ChevronRight,
  Link2,
  Radio,
  RotateCcw,
  Settings,
  Smartphone,
} from 'lucide-react';
import { getOnlineRelayUrl } from '../network/transport';
import { parseHostAddress, type SavedRoomTarget, type UserPreferences } from '../network/storage';
import type { PlayerProfile } from '../types/protocol';
import { ModalShell } from './ModalShell';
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
  onHostOnline?: (profile: PlayerProfile) => void;
  onSolo: (profile: PlayerProfile) => void;
  onPassAndPlay: (profile: PlayerProfile) => void;
  onJoin: (host: string, httpPort: number, wsPort?: number, profile?: PlayerProfile) => void;
  onJoinOnline?: (roomCode: string, profile?: PlayerProfile) => void;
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
  onHostOnline,
  onSolo,
  onPassAndPlay,
  onJoin,
  onJoinOnline,
  onInvalidAddress,
}) => {
  const onlineConfigured = Boolean(getOnlineRelayUrl());
  const urlRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('room') || '';
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }, []);
  const detectedOriginHost = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const h = window.location.hostname;
    const p = Number(window.location.port) || (window.location.protocol === 'https:' ? 443 : 80);
    if (!h || h === 'localhost' || h === '127.0.0.1' || p === 5173) return null;
    // Don't treat Cloudflare Pages / Vercel HTTPS domains as a local LAN server
    if (h.endsWith('.pages.dev') || h.endsWith('.vercel.app') || h.endsWith('.github.io') || h.endsWith('.netlify.app')) {
      return null;
    }
    return { host: h, httpPort: p };
  }, []);

  const [joinInput, setJoinInput] = useState<string>(() => {
    if (urlRoomCode) return urlRoomCode;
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
    const trimmed = joinInput.trim();
    // 3–8 alphanumeric chars without dots/colons = Online Room Code!
    if (/^[a-zA-Z0-9]{3,8}$/.test(trimmed) && onJoinOnline) {
      setJoinOpen(false);
      onJoinOnline(trimmed.toUpperCase(), ensureName());
      return;
    }
    const parsed = parseHostAddress(trimmed);
    if (!parsed) {
      onInvalidAddress('Enter a 4-letter Room Code (e.g. K7P2) or LAN IP:Port (192.168.43.1:8080).');
      return;
    }
    setJoinOpen(false);
    onJoin(parsed.host, parsed.httpPort, undefined, ensureName());
  };

  const displayName = profile.nickname.trim() || 'Player';

  return (
    <div className="tabletop-bg min-h-full w-full flex flex-col safe-area-pad">
      <div className="flex-1 w-full max-w-[460px] mx-auto px-4 py-6 flex flex-col justify-between gap-6">
        {/* Friendly Top Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon-192.png"
              alt="Desk Arcade"
              className="h-11 w-11 rounded-2xl border border-white/[0.12] shadow-md shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-[#F5F6FA] leading-tight">
                Desk Arcade
              </h1>
              <p className="text-xs text-[#A3A7C0] truncate">
                Game Night Hub · Offline LAN
              </p>
            </div>
          </div>

          {prefs && onUpdatePrefs && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="h-10 w-10 rounded-xl bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] text-[#D7DAE8] hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <Settings className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Main Centered Content */}
        <div className="space-y-4 my-auto">
          {/* Compact Clickable Player Badge */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full h-16 rounded-2xl bg-[#242636] border border-white/[0.08] hover:bg-[#2E3144] px-3.5 flex items-center justify-between gap-3 transition active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="h-10 w-10 rounded-full flex items-center justify-center text-xl shrink-0 border-2"
                style={{
                  backgroundColor: `${profile.color}24`,
                  borderColor: profile.color,
                }}
              >
                {profile.emoji}
              </div>
              <div className="text-left min-w-0">
                <div className="text-sm font-bold text-[#F5F6FA] truncate">
                  {displayName}
                </div>
                <div className="text-[11px] text-[#A3A7C0] flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: profile.color }}
                  />
                  <span>Ready to play</span>
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#2E3144] px-3 py-1.5 text-xs font-semibold text-[#E2E4F0] shrink-0">
              Edit
              <ChevronRight className="h-3.5 w-3.5 text-[#A3A7C0]" />
            </span>
          </button>

          {/* Prominent CTA when an ?room=CODE invite link or local LAN host is detected */}
          {urlRoomCode && onJoinOnline ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onJoinOnline(urlRoomCode, ensureName())}
              className="w-full rounded-2xl btn-3d-coral py-3.5 px-4 flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60"
            >
              <span className="text-base font-bold">Join Online Room {urlRoomCode}</span>
              <span className="text-[11px] font-mono opacity-85">
                Invite link detected · works on iPhone &amp; Android
              </span>
            </button>
          ) : detectedOriginHost ? (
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
              className="w-full rounded-2xl btn-3d-coral py-3.5 px-4 flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60"
            >
              <span className="text-base font-bold">Join Room</span>
              <span className="text-[11px] font-mono opacity-85">
                {detectedOriginHost.host}:{detectedOriginHost.httpPort}
              </span>
            </button>
          ) : onlineConfigured && onHostOnline ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onHostOnline(ensureName())}
              className="w-full rounded-2xl btn-3d-coral py-3.5 px-4 flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60"
            >
              <span className="text-base font-bold">Host Online Room</span>
              <span className="text-[11px] opacity-85">
                Share 4-letter code · iPhone, Android &amp; PC
              </span>
            </button>
          ) : null}

          {/* 2×2 Warm Tactile Play Mode Cards */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onHost(ensureName())}
              className="rounded-3xl bg-[#242636] border border-white/[0.08] border-b-4 border-b-[#151621] hover:bg-[#2E3144] active:border-b active:translate-y-[2px] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#FF6B4A]/18 text-[#FF8A70] flex items-center justify-center">
                <Radio className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[15px] font-bold text-[#F5F6FA]">Host Party</div>
                <div className="text-xs text-[#A3A7C0] leading-snug">
                  Create room &amp; QR
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setJoinOpen(true)}
              className="rounded-3xl bg-[#242636] border border-white/[0.08] border-b-4 border-b-[#151621] hover:bg-[#2E3144] active:border-b active:translate-y-[2px] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#6384F5]/18 text-[#8EA6FA] flex items-center justify-center">
                <Link2 className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[15px] font-bold text-[#F5F6FA]">Join Room</div>
                <div className="text-xs text-[#A3A7C0] leading-snug">
                  Enter code / IP
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onPassAndPlay(ensureName())}
              className="rounded-3xl bg-[#242636] border border-white/[0.08] border-b-4 border-b-[#151621] hover:bg-[#2E3144] active:border-b active:translate-y-[2px] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#F4B740]/18 text-[#F7CA63] flex items-center justify-center">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[15px] font-bold text-[#F5F6FA]">Pass &amp; Play</div>
                <div className="text-xs text-[#A3A7C0] leading-snug">
                  Share 1 phone
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onSolo(ensureName())}
              className="rounded-3xl bg-[#242636] border border-white/[0.08] border-b-4 border-b-[#151621] hover:bg-[#2E3144] active:border-b active:translate-y-[2px] p-4 text-left flex flex-col gap-3 transition cursor-pointer disabled:opacity-60"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#34C77B]/18 text-[#63D99B] flex items-center justify-center">
                <Bot className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[15px] font-bold text-[#F5F6FA]">Play vs Bots</div>
                <div className="text-xs text-[#A3A7C0] leading-snug">
                  Quick solo match
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Cozy Minimal Footer */}
        <div className="text-center text-xs text-[#8589A6]">
          No internet needed · Same Wi-Fi or Hotspot
        </div>
      </div>

      {/* Join Room Modal (Portal ModalShell) */}
      <ModalShell
        open={joinOpen}
        title="Join Room"
        subtitle="Enter the address shown on the Host QR"
        icon={
          <div className="h-10 w-10 rounded-xl bg-[#6384F5]/18 text-[#8EA6FA] flex items-center justify-center">
            <Link2 className="h-5 w-5" />
          </div>
        }
        onClose={() => setJoinOpen(false)}
        footer={
          <button
            type="submit"
            form="join-room-form"
            disabled={isBusy}
            className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer disabled:opacity-60"
          >
            {isBusy ? 'Connecting…' : 'Join Now'}
          </button>
        }
      >
        <form id="join-room-form" onSubmit={handleJoinSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#C6CAE0]">
              Host Address
            </label>
            <input
              type="text"
              autoFocus
              placeholder="Room Code (K7P2) or 192.168.43.1:8080"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              className="w-full rounded-xl bg-[#1A1B26] border border-white/[0.1] focus:border-[#FF6B4A] focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#6E728E]"
            />
          </div>

          {lastRoom && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setJoinOpen(false);
                onJoin(lastRoom.host, lastRoom.httpPort, lastRoom.wsPort, ensureName());
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl btn-3d-surface py-2.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#F4B740]" />
              <span>Reconnect:</span>
              <span className="font-mono text-white">{lastRoom.host}:{lastRoom.httpPort}</span>
            </button>
          )}
        </form>
      </ModalShell>

      <ProfileModal
        open={profileOpen}
        profile={profile}
        onUpdateProfile={onUpdateProfile}
        onClose={() => setProfileOpen(false)}
      />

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
