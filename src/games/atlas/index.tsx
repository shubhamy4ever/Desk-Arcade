import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_ATLAS_CONFIG,
  createInitialAtlasState,
  reduceAtlas,
  type AtlasAction,
  type AtlasConfig,
  type AtlasState,
} from './logic';

const AtlasSettings: React.FC<GameSettingsProps<AtlasConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex gap-2 text-xs">
    {(['classic', 'bomb'] as const).map((m) => (
      <button key={m} type="button" disabled={disabled} onClick={() => onChange({ mode: m })} className={`flex-1 rounded-xl border py-2 font-bold ${config.mode === m ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
        {m === 'classic' ? 'Classic Timer' : '💣 Bomb Fuse (3 Lives)'}
      </button>
    ))}
  </div>
);

const AtlasBoard: React.FC<GameBoardProps<AtlasState, AtlasAction>> = ({ view, myPlayerId, dispatch }) => {
  const [input, setInput] = useState('');
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-4 text-center space-y-1">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">Next Place Starts With</div>
        <div className="text-5xl font-black text-cyan-300">{view.requiredLetter}</div>
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className={`rounded-full border px-2.5 py-1 text-xs ${p.eliminated ? 'opacity-35 line-through' : p.id === active?.id ? 'border-cyan-400 bg-slate-800' : 'border-slate-800 bg-slate-900/70'}`}>
            {p.emoji} {p.nickname} {'❤️'.repeat(p.lives)}
          </div>
        ))}
      </div>

      {isMyTurn && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!input.trim()) return;
            dispatch({ type: 'SUBMIT', place: input });
            setInput('');
          }}
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Place starting with ${view.requiredLetter}...`} className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 cursor-pointer">Go</button>
        </form>
      )}

      <div className="flex flex-wrap gap-1 justify-center">
        {view.usedPlaces.slice(-12).map((p) => (
          <span key={p} className="rounded-lg bg-slate-900 border border-slate-800 px-2 py-0.5 text-[11px] capitalize text-slate-400">
            {p}
          </span>
        ))}
      </div>
    </div>
  );
};

export const atlasPlugin: GamePlugin<AtlasState, AtlasState, AtlasAction, AtlasConfig> = {
  id: 'atlas',
  name: 'Atlas Word Chain',
  tagline: 'Countries, capitals & Indian cities chain — Classic or Bomb Fuse!',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Name a place starting with the last letter of the previous answer.',
    'Backed by an offline list of countries, capitals, major cities & Indian states/cities.',
    'No repeats allowed. Last player with lives wins!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🌍',
  accentColor: '#38BDF8',
  defaultConfig: DEFAULT_ATLAS_CONFIG,
  createInitialState: createInitialAtlasState,
  reduce: (s, a, id) => reduceAtlas(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getAutoMove: () => ({ type: 'TIMEOUT' }),
  renderBoard: AtlasBoard,
  renderSettings: AtlasSettings,
};

