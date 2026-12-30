import React, { useEffect, useState } from 'react';
import { ScrollText, X } from 'lucide-react';
import type { GameLogEntry } from '../types/protocol';

interface GameLogDrawerProps {
  open: boolean;
  entries: GameLogEntry[];
  onClose: () => void;
}

function formatAge(timestamp: number, now: number): string {
  const secs = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (secs < 5) return 'now';
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h`;
}

const TONE_CLASS: Record<NonNullable<GameLogEntry['tone']>, string> = {
  neutral: 'border-slate-800/80 bg-slate-900/60 text-slate-200',
  info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-100',
  danger: 'border-rose-500/40 bg-rose-500/12 text-rose-100',
  success: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100',
};

export const GameLogDrawer: React.FC<GameLogDrawerProps> = ({
  open,
  entries,
  onClose,
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [open]);

  if (!open) return null;

  const newestFirst = [...entries].reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-end sm:justify-start bg-black/60 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-96 sm:mt-14 sm:mr-3 max-h-[65vh] sm:max-h-[75vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-700/80 bg-[#0F141D] shadow-2xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/90 shrink-0">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-black text-white">Game Log</span>
            <span className="text-[11px] font-mono text-slate-400">
              ({entries.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game log"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {newestFirst.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No actions yet — moves will appear here.
            </div>
          ) : (
            newestFirst.map((entry, idx) => {
              const tone = entry.tone || 'neutral';
              return (
                <div
                  key={entry.id}
                  className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${TONE_CLASS[tone]} ${
                    idx === 0 ? 'ring-1 ring-white/10' : 'opacity-90'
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
                    {formatAge(entry.timestamp, now)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

