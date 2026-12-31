import React, { useMemo, useState } from 'react';
import { Bot, Radio, RotateCcw, Smartphone, Users, WifiOff } from 'lucide-react';
import { playSfx, playTestSound } from '../audio/sfxEngine';
import { AVATAR_EMOJIS, PLAYER_COLORS } from '../engine/colors';
import { parseHostAddress, type SavedRoomTarget, type UserPreferences } from '../network/storage';
import type { PlayerProfile } from '../types/protocol';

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
  const [showJoinPanel, setShowJoinPanel] = useState<boolean>(Boolean(detectedOriginHost));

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

  const handleHostClick = () => {
    onHost(ensureName());
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseHostAddress(joinInput);
    if (!parsed) {
      onInvalidAddress('Enter a valid IP:Port (for example 192.168.43.1:8080).');
      return;
    }
    onJoin(parsed.host, parsed.httpPort, undefined, ensureName());
  };

  return (
    <div className="min-h-full w-full flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
            <WifiOff className="h-3 w-3" />
            Offline LAN Hub
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white flex items-center justify-center gap-3">
            <img
              src="/icon-192.png"
              alt="Desk Arcade logo"
              className="h-11 w-11 rounded-2xl shadow-[0_0_24px_rgba(34,211,238,0.28)]"
            />
            Desk Arcade
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Zero internet. Zero accounts. Host on one phone, scan the QR code, and play locally.
          </p>
        </div>

        {/* Profile Card */}
        <div className="glass-panel rounded-3xl p-4 space-y-4">
          <div className="flex items-center gap-3">
            <div
              className="h-14 w-14 rounded-2xl flex items-center justify-center text-3xl shrink-0 border-2 transition"
              style={{
                backgroundColor: `${profile.color}22`,
                borderColor: `${profile.color}aa`,
                boxShadow: `0 0 22px ${profile.color}28`,
              }}
            >
              {profile.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1">
                Nickname
              </label>
              <input
                type="text"
                maxLength={18}
                placeholder="Enter your name..."
                value={profile.nickname}
                onChange={(e) => onUpdateProfile({ nickname: e.target.value })}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm font-semibold text-white placeholder:text-slate-600"
              />
            </div>
          </div>

          {/* Color Picker */}
          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Accent Colour
            </div>
            <div className="flex items-center justify-between gap-2">
              {PLAYER_COLORS.map((color) => {
                const selected = profile.color.toUpperCase() === color.toUpperCase();
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => onUpdateProfile({ color })}
                    aria-label={`Select color ${color}`}
                    className={`h-8 flex-1 rounded-xl border-2 transition cursor-pointer ${
                      selected ? 'scale-105 border-white shadow-lg' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: color,
                      boxShadow: selected ? `0 0 16px ${color}88` : undefined,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Emoji Picker */}
          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Your Player Avatar
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {AVATAR_EMOJIS.map((emoji) => {
                const selected = profile.emoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onUpdateProfile({ emoji })}
                    className={`h-10 rounded-xl text-xl border transition cursor-pointer ${
                      selected
                        ? 'border-cyan-400/80 bg-cyan-500/20 scale-105'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detected QR-scan banner */}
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
            className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:brightness-110 active:scale-[0.98] py-3.5 px-4 text-sm font-black text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.28)] transition cursor-pointer disabled:opacity-60"
          >
            Join Host Room ({detectedOriginHost.host}:{detectedOriginHost.httpPort})
          </button>
        )}

        {/* Primary Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleHostClick}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] py-4 px-3 text-slate-950 font-black shadow-[0_0_26px_rgba(34,211,238,0.25)] transition cursor-pointer disabled:opacity-60"
          >
            <Radio className="h-5 w-5" />
            <span className="text-sm">Host Room</span>
            <span className="text-[10px] font-semibold opacity-75">Start LAN Server</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setShowJoinPanel((v) => !v)}
            className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border py-4 px-3 font-bold transition active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
              showJoinPanel
                ? 'border-cyan-400/60 bg-slate-800/90 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-slate-500'
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="text-sm">Join Room</span>
            <span className="text-[10px] text-slate-400">Enter IP:Port</span>
          </button>
        </div>

        {/* Offline Local Modes */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSolo(ensureName())}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 active:scale-[0.98] py-3 px-3 text-violet-100 font-bold transition cursor-pointer disabled:opacity-60"
          >
            <Bot className="h-4 w-4 text-violet-300 shrink-0" />
            <div className="text-left leading-tight">
              <div className="text-xs font-black">Solo vs Bots</div>
              <div className="text-[10px] font-medium text-violet-300/80">Instant offline</div>
            </div>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onPassAndPlay(ensureName())}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 active:scale-[0.98] py-3 px-3 text-amber-100 font-bold transition cursor-pointer disabled:opacity-60"
          >
            <Smartphone className="h-4 w-4 text-amber-300 shrink-0" />
            <div className="text-left leading-tight">
              <div className="text-xs font-black">Pass &amp; Play</div>
              <div className="text-[10px] font-medium text-amber-300/80">1 phone, friends</div>
            </div>
          </button>
        </div>

        {/* Manual Join Form */}
        {showJoinPanel && (
          <form onSubmit={handleJoinSubmit} className="glass-panel rounded-2xl p-3.5 space-y-2.5">
            <label className="block text-[11px] uppercase tracking-wider text-slate-400">
              Host IP Address & Port
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="192.168.43.1:8080"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                className="flex-1 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm font-mono text-white placeholder:text-slate-600"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-slate-100 hover:bg-white text-slate-950 px-4 py-2 text-sm font-black transition cursor-pointer disabled:opacity-60"
              >
                {isBusy ? '...' : 'Go'}
              </button>
            </div>
            {lastRoom && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  onJoin(lastRoom.host, lastRoom.httpPort, lastRoom.wsPort, ensureName())
                }
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/60 hover:bg-slate-800 py-2 text-xs font-semibold text-slate-300 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
                Quick Reconnect: {lastRoom.host}:{lastRoom.httpPort}
              </button>
            )}
          </form>
        )}

        {/* Silent Desk Preferences */}
        {prefs && onUpdatePrefs && (
          <div className="glass-panel rounded-2xl px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.soundEnabled}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    onUpdatePrefs({ soundEnabled: enabled });
                    if (enabled) playTestSound();
                  }}
                  className="accent-cyan-400"
                />
                SFX
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.hapticsEnabled}
                  onChange={(e) => onUpdatePrefs({ hapticsEnabled: e.target.checked })}
                  className="accent-cyan-400"
                />
                Haptics
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => onUpdatePrefs({ reducedMotion: e.target.checked })}
                  className="accent-cyan-400"
                />
                Reduced Motion
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(prefs.showFpsMeter)}
                  onChange={(e) => onUpdatePrefs({ showFpsMeter: e.target.checked })}
                  className="accent-emerald-400"
                />
                FPS Meter
              </label>
            </div>
            {prefs.soundEnabled && (
              <div className="flex items-center gap-2.5 pt-1 border-t border-slate-800/80">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">
                  Volume
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((prefs.soundVolume ?? 0.7) * 100)}
                  onChange={(e) =>
                    onUpdatePrefs({ soundVolume: Number(e.target.value) / 100 })
                  }
                  className="flex-1 accent-cyan-400 h-1.5 cursor-pointer"
                />
                <span className="text-[10px] font-mono text-slate-300 w-7 text-right">
                  {Math.round((prefs.soundVolume ?? 0.7) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => playSfx('score', true)}
                  className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-2 py-0.5 text-[10px] font-bold text-cyan-200 cursor-pointer"
                >
                  Test
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

