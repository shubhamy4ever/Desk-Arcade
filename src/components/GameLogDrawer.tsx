import React, { useEffect, useRef, useState } from 'react';
import { Bug, Check, Copy, Gauge, ScrollText, Trash2, X } from 'lucide-react';
import { loadPreferences, savePreferences } from '../network/storage';
import { useGameStore } from '../store/gameStore';
import type { GameLogEntry } from '../types/protocol';
import { systemLog, type SystemLogEntry, type SystemLogLevel } from '../utils/systemLog';

interface GameLogDrawerProps {
  open: boolean;
  entries: GameLogEntry[];
  roomCode?: string;
  serverIp?: string;
  gameId?: string;
  onClose: () => void;
}

function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

const MATCH_TONE_CLASS: Record<NonNullable<GameLogEntry['tone']>, string> = {
  neutral: 'border-slate-800/80 bg-slate-900/60 text-slate-200',
  info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-100',
  danger: 'border-rose-500/40 bg-rose-500/12 text-rose-100',
  success: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100',
};

const SYS_LEVEL_CLASS: Record<SystemLogLevel, string> = {
  info: 'border-slate-800/80 bg-slate-900/60 text-slate-300',
  net: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200',
  bot: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  error: 'border-rose-500/45 bg-rose-500/15 text-rose-200',
};

export const GameLogDrawer: React.FC<GameLogDrawerProps> = React.memo(({
  open,
  entries,
  roomCode,
  serverIp,
  gameId,
  onClose,
}) => {
  const [tab, setTab] = useState<'match' | 'system'>('match');
  const [sysEntries, setSysEntries] = useState<SystemLogEntry[]>(() =>
    open ? systemLog.getEntries() : []
  );
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);
  const showFpsMeter = useGameStore((s) => s.showFpsMeter);
  const setShowFpsMeter = useGameStore((s) => s.setShowFpsMeter);
  const matchEndRef = useRef<HTMLDivElement | null>(null);
  const sysEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || tab !== 'system') return;
    setSysEntries(systemLog.getEntries());
    return systemLog.subscribe(setSysEntries);
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    if (tab === 'match') {
      matchEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else {
      sysEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, tab, entries.length, sysEntries.length]);

  if (!open) return null;

  const handleCopy = async () => {
    const text =
      tab === 'match'
        ? entries
            .map((e) => `[${formatClock(e.timestamp)}] ${e.text}`)
            .join('\n') || 'No match log entries yet.'
        : systemLog.formatAsText({ roomCode, ip: serverIp, gameId });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  const handleClearSystem = () => {
    systemLog.clear();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-end sm:justify-start bg-black/60 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[420px] sm:mt-14 sm:mr-3 max-h-[70vh] sm:max-h-[78vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-700/80 bg-[#0F141D] shadow-2xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/90 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('match')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition cursor-pointer ${
                tab === 'match'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
              Match ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('system')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition cursor-pointer ${
                tab === 'system'
                  ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Bug className="h-3.5 w-3.5" />
              Debug ({sysEntries.length})
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              title="Copy logs"
              className="rounded-lg px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 inline-flex items-center gap-1 transition cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {tab === 'system' && (
              <button
                type="button"
                onClick={handleClearSystem}
                title="Clear debug logs"
                className="rounded-lg p-1.5 text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close logs drawer"
              className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Meta strip for Debug tab */}
        {tab === 'system' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b border-slate-800/70 bg-slate-950/70 text-[10px] font-mono text-slate-400">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>Room: {roomCode || 'local'}</span>
              <span>IP: {serverIp || 'offline'}</span>
              <span>Game: {gameId || 'lobby'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !showFpsMeter;
                setShowFpsMeter(next);
                const prefs = loadPreferences();
                savePreferences({ ...prefs, showFpsMeter: next });
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                showFpsMeter
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <Gauge className="h-3 w-3" />
              FPS {showFpsMeter ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        {/* Log List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {tab === 'match' ? (
            entries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No match events yet — moves and scores appear here live.
              </div>
            ) : (
              <>
                {entries.map((entry, idx) => {
                  const tone = entry.tone || 'neutral';
                  const isNewest = idx === entries.length - 1;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${MATCH_TONE_CLASS[tone]} ${
                        isNewest ? 'ring-1 ring-white/15' : 'opacity-90'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {entry.actorColor && (
                          <span
                            className="mt-1 h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: entry.actorColor }}
                          />
                        )}
                        <span className="leading-snug break-words">{entry.text}</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0 mt-0.5">
                        {formatClock(entry.timestamp)}
                      </span>
                    </div>
                  );
                })}
                <div ref={matchEndRef} />
              </>
            )
          ) : sysEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No diagnostic events yet.
            </div>
          ) : (
            <>
              {sysEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-mono ${SYS_LEVEL_CLASS[entry.level]}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-wider opacity-75 mb-0.5">
                    <span>
                      [{entry.level}] {entry.source}
                    </span>
                    <span>{formatClock(entry.timestamp)}</span>
                  </div>
                  <div className="break-words leading-snug">{entry.message}</div>
                </div>
              ))}
              <div ref={sysEndRef} />
            </>
          )}
        </div>
      </div>
    </div>
  );
});
