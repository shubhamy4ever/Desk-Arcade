import React from 'react';
import type { GamePlugin } from '../games/types';
import { ModalShell } from './ModalShell';

interface RulesModalProps {
  open: boolean;
  plugin?: GamePlugin;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = React.memo(({ open, plugin, onClose }) => (
  <ModalShell
    open={Boolean(open && plugin)}
    title={plugin?.name ?? 'Rules'}
    subtitle={
      plugin
        ? `${plugin.minPlayers}–${plugin.maxPlayers} players · ${
            plugin.playStyle === 'silent'
              ? 'Silent Desk'
              : plugin.playStyle === 'hangout'
                ? 'Hangout / Party'
                : 'Silent or Hangout'
          }`
        : undefined
    }
    icon={
      plugin ? (
        <div className="h-11 w-11 rounded-2xl bg-[#2E3144] flex items-center justify-center text-2xl">
          {plugin.icon}
        </div>
      ) : undefined
    }
    onClose={onClose}
    footer={
      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-2xl btn-3d-coral py-3 text-sm cursor-pointer"
      >
        Got It
      </button>
    }
  >
    {plugin && (
      <ul className="space-y-3 text-sm text-[#E2E4F0]">
        {plugin.rulesSummary.map((line, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="mt-1 h-5 w-5 rounded-full bg-[#2E3144] text-[#F4B740] text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
              {i + 1}
            </span>
            <span className="leading-relaxed">{line}</span>
          </li>
        ))}
      </ul>
    )}
  </ModalShell>
));
