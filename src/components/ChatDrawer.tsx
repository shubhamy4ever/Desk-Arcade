import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { QUICK_PINGS, type ChatMessage } from '../types/protocol';
import { ModalShell } from './ModalShell';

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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSend(clean, false);
    setDraft('');
  };

  return (
    <ModalShell
      open={open}
      title="Table Chat"
      subtitle="Quick pings & silent messages"
      icon={
        <div className="h-10 w-10 rounded-xl bg-[#2E3144] text-[#9B7BF7] flex items-center justify-center">
          <MessageSquare className="h-5 w-5" />
        </div>
      }
      onClose={onClose}
      footer={
        <form onSubmit={submit} className="flex gap-2">
          <input
            type="text"
            maxLength={180}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Say something…"
            className="flex-1 rounded-xl bg-[#1A1B26] border border-white/[0.1] focus:border-[#FF6B4A] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#7E829C]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="rounded-xl btn-3d-coral disabled:opacity-40 px-4 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      }
    >
      <div className="space-y-3">
        {/* Preset Quick Pings */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PINGS.map((ping) => (
            <button
              key={ping}
              type="button"
              onClick={() => onSend(ping, true)}
              className="rounded-full border border-white/[0.1] bg-[#2E3144] hover:bg-[#3A3E56] px-3 py-1 text-xs font-semibold text-[#F5F6FA] transition cursor-pointer active:scale-95"
            >
              {ping}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="space-y-2 min-h-[150px]">
          {messages.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#7E829C]">
              No messages yet — tap a quick ping or type below.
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
                    className="text-[11px] font-semibold mb-0.5 px-1"
                    style={{ color: m.color }}
                  >
                    {m.nickname}
                  </span>
                  <div
                    className={`rounded-2xl px-3.5 py-2 text-xs max-w-[85%] break-words ${
                      m.isPing
                        ? 'bg-[#F4B740]/15 border border-[#F4B740]/40 text-[#FFE8B6] font-semibold'
                        : mine
                          ? 'bg-[#FF6B4A] text-white font-medium'
                          : 'bg-[#1A1B26] border border-white/[0.08] text-[#E2E4F0]'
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
      </div>
    </ModalShell>
  );
});
