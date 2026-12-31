import React from 'react';
import type { ReactionEvent } from '../types/protocol';

export const ReactionOverlay: React.FC<{ reactions: ReactionEvent[] }> = React.memo(({
  reactions,
}) => {
  if (reactions.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center overflow-hidden h-56">
      <div className="relative w-full max-w-md h-full">
        {reactions.map((rx, idx) => {
          const leftPct = 15 + ((rx.id.charCodeAt(rx.id.length - 1) + idx * 17) % 70);
          return (
            <div
              key={rx.id}
              className="absolute bottom-0 flex flex-col items-center animate-float-reaction"
              style={{ left: `${leftPct}%` }}
            >
              <span className="text-3xl drop-shadow-lg">{rx.emoji}</span>
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-950/85 border border-slate-700/70 whitespace-nowrap"
                style={{ color: rx.color }}
              >
                {rx.nickname}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

