import React, { useEffect, useRef, useState } from 'react';
import { Bug, Check, Copy, Gauge, ScrollText, Trash2 } from 'lucide-react';
import { loadPreferences, savePreferences } from '../network/storage';
import { useGameStore } from '../store/gameStore';
import type { GameLogEntry } from '../types/protocol';
import { systemLog, type SystemLogEntry, type SystemLogLevel } from '../utils/systemLog';
import { ModalShell } from './ModalShell';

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
  neutral: 'border-white/[0.06] bg-[#1A1B26] text-[#E2E4F0]',
  info: 'border-[#6384F5]/30 bg-[#6384F5]/12 text-[#DCE4FF]',
  warning: 'border-[#F4B740]/35 bg-[#F4B740]/12 text-[#FFE8B6]',
  danger: 'border-[#E85D75]/40 bg-[#E85D75]/15 text-[#FFD6DF]',
  success: 'border-[#34C77B]/40 bg-[#34C77B]/15 text-[#D2F8E4]',
};

const SYS_LEVEL_CLASS: Record<SystemLogLevel, string> = {
  info: 'border-white/[0.06] bg-[#1A1B26] text-[#C6CAE0]',
  net: 'border-[#2FB8AC]/35 bg-[#2FB8AC]/12 text-[#CCF2EE]',
  bot: 'border-[#9B7BF7]/35 bg-[#9B7BF7]/12 text-[#E4DCFF]',
  warn: 'border-[#F4B740]/40 bg-[#F4B740]/12 text-[#FFE8B6]',
  error: 'border-[#E85D75]/45 bg-[#E85D75]/15 text-[#FFD6DF]',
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
  const showFpsMeter = useGameStore((s) => s.showFpsMeter);
  const setShowFpsMeter = useGameStore((s) => s.setShowFpsMeter);
  const matchEndRef = useRef<HTMLDivElement | null>(null);
  const sysEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  const handleCopy = async () => {
    const text =
      tab === 'match'
        ? entries.map((e) => `[${formatClock(e.timestamp)}] ${e.text}`).join('\n') ||
          'No match log entries yet.'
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

  return (
    <ModalShell
      open={open}
      title="Match Activity"
      subtitle={`Room #${roomCode || 'local'} · ${serverIp || 'offline'}`}
      icon={
        <div className="h-10 w-10 rounded-xl bg-[#2E3144] text-[#F4B740] flex items-center justify-center">
          <ScrollText className="h-5 w-5" />
        </div>
      }
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 rounded-2xl btn-3d-surface py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#34C77B]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied!' : 'Copy Logs'}
          </button>
          {tab === 'system' && (
            <button
              type="button"
              onClick={() => systemLog.clear()}
              className="rounded-2xl bg-[#3C2029] border border-[#E85D75]/40 px-4 py-2.5 text-xs font-semibold text-[#FFD6DF] flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {/* Segmented Tab Bar */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#1A1B26] p-1 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => setTab('match')}
            className={`rounded-lg py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'match' ? 'bg-[#2E3144] text-white' : 'text-[#A3A7C0] hover:text-white'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Match ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('system')}
            className={`rounded-lg py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'system' ? 'bg-[#2E3144] text-white' : 'text-[#A3A7C0] hover:text-white'
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            Debug ({sysEntries.length})
          </button>
        </div>

        {tab === 'system' && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1A1B26] border border-white/[0.06] px-3 py-2 text-[11px] font-mono text-[#A3A7C0]">
            <span>Game: {gameId || 'lobby'}</span>
            <button
              type="button"
              onClick={() => {
                const next = !showFpsMeter;
                setShowFpsMeter(next);
                const prefs = loadPreferences();
                savePreferences({ ...prefs, showFpsMeter: next });
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                showFpsMeter
                  ? 'border-[#34C77B]/60 bg-[#34C77B]/15 text-[#D2F8E4]'
                  : 'border-white/[0.1] bg-[#2E3144] text-[#C6CAE0]'
              }`}
            >
              <Gauge className="h-3 w-3" />
              FPS {showFpsMeter ? 'On' : 'Off'}
            </button>
          </div>
        )}

        {/* Log Feed */}
        <div className="space-y-1.5 min-h-[160px]">
          {tab === 'match' ? (
            entries.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#7E829C]">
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
                      <span className="text-[10px] font-mono text-[#7E829C] shrink-0 mt-0.5 tabular-nums">
                        {formatClock(entry.timestamp)}
                      </span>
                    </div>
                  );
                })}
                <div ref={matchEndRef} />
              </>
            )
          ) : sysEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#7E829C]">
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
                    <span className="tabular-nums">{formatClock(entry.timestamp)}</span>
                  </div>
                  <div className="break-words leading-snug">{entry.message}</div>
                </div>
              ))}
              <div ref={sysEndRef} />
            </>
          )}
        </div>
      </div>
    </ModalShell>
  );
});
