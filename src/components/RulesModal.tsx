import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { GamePlugin } from '../games/types';

interface RulesModalProps {
  open: boolean;
  plugin?: GamePlugin;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = React.memo(({ open, plugin, onClose }) => {
  if (!open || !plugin) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-700/80 bg-[#101520] p-5 shadow-2xl space-y-4 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-3xl">{plugin.icon}</span>
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-1.5">
                {plugin.name}
                <HelpCircle className="h-4 w-4 text-cyan-400" />
              </h3>
              <p className="text-xs text-slate-400">
                {plugin.minPlayers}–{plugin.maxPlayers} players ·{' '}
                {plugin.playStyle === 'silent'
                  ? 'Silent Desk'
                  : plugin.playStyle === 'hangout'
                    ? 'Hangout / Party'
                    : 'Silent or Hangout'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="rounded-xl p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="space-y-2 text-sm text-slate-200">
          {plugin.rulesSummary.map((line, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span
                className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: plugin.accentColor }}
              />
              <span className="leading-snug">{line}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-bold text-slate-100 transition cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
});

