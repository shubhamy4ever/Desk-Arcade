import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { QUICK_PINGS, type ChatMessage } from '../types/protocol';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  myPlayerId: string;
  onSend: (text: string, isPing?: boolean) => void;
  onClose: () => void;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = React.memo(({
  open,
  messages,
  myPlayerId,
  onSend,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSend(clean, false);
    setDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:items-end sm:justify-start bg-black/60 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-96 sm:mt-14 sm:mr-3 max-h-[70vh] sm:max-h-[75vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-700/80 bg-[#0F141D] shadow-2xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/90 shrink-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-black text-white">Room Chat & Pings</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Silent Quick-Pings */}
        <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-slate-800/70 bg-slate-950/50 shrink-0">
          {QUICK_PINGS.map((ping) => (
            <button
              key={ping}
              type="button"
              onClick={() => onSend(ping, true)}
              className="rounded-full border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition cursor-pointer active:scale-95"
            >
              {ping}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[140px]">
          {messages.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Silent table chat — send a quick ping or message.
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.playerId === myPlayerId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <span
                    className="text-[10px] font-bold mb-0.5 px-1"
                    style={{ color: m.color }}
                  >
                    {m.nickname}
                  </span>
                  <div
                    className={`rounded-2xl px-3 py-1.5 text-xs max-w-[85%] break-words ${
                      m.isPing
                        ? 'bg-cyan-500/15 border border-cyan-400/40 text-cyan-100 font-semibold'
                        : mine
                          ? 'bg-slate-700/80 text-white'
                          : 'bg-slate-900 border border-slate-800 text-slate-200'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form onSubmit={submit} className="flex gap-2 p-2.5 border-t border-slate-800/80 shrink-0">
          <input
            type="text"
            maxLength={180}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message room..."
            className="flex-1 rounded-xl bg-slate-950/90 border border-slate-700/80 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-white placeholder:text-slate-600"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 px-3 text-slate-950 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
});

