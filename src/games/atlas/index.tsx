import React, { useEffect, useRef, useState } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_ATLAS_CONFIG,
  createInitialAtlasState,
  getAtlasBotMove,
  reduceAtlas,
  type AtlasAction,
  type AtlasConfig,
  type AtlasState,
} from './logic';

const AtlasSettings: React.FC<GameSettingsProps<AtlasConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-2">
      {(['classic', 'bomb'] as const).map((m) => (
        <button key={m} type="button" disabled={disabled} onClick={() => onChange({ ...config, mode: m })} className={`flex-1 rounded-xl border py-2 font-bold ${config.mode === m ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
          {m === 'classic' ? 'Classic Timer' : '💣 Bomb Fuse (3 Lives)'}
        </button>
      ))}
    </div>
    <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 cursor-pointer">
      <span className="text-slate-200">Lenient Mode (allow any real place + Dispute)</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={config.lenientGroupMode}
        onChange={(e) => onChange({ ...config, lenientGroupMode: e.target.checked })}
        className="accent-cyan-400"
      />
    </label>
  </div>
);

const AtlasBoard: React.FC<GameBoardProps<AtlasState, AtlasAction>> = ({ view, myPlayerId, dispatch }) => {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const active = view.players[view.currentTurnIndex];
  const isMyTurn = active?.id === myPlayerId && !view.winnerId;

  useEffect(() => {
    if (isMyTurn) {
      const t = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(t);
    }
  }, [isMyTurn, view.seq]);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-3xl p-5 text-center space-y-1.5 border border-cyan-400/35">
        <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Next Place Starts With
        </div>
        <div className="text-7xl font-black text-cyan-300 leading-none drop-shadow-[0_0_20px_rgba(34,211,238,0.4)]">
          {view.requiredLetter}
        </div>
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
        {view.lastPlace && (
          <div className="inline-block rounded-full bg-slate-800 border border-slate-700 px-3 py-0.5 text-[11px] font-bold capitalize text-amber-200">
            Last: {view.lastPlace}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div key={p.id} className={`rounded-full border px-2.5 py-1 text-xs ${p.eliminated ? 'opacity-35 line-through' : p.id === active?.id ? 'border-cyan-400 bg-slate-800' : 'border-slate-800 bg-slate-900/70'}`}>
            {p.emoji} {p.nickname} {'❤️'.repeat(p.lives)}
          </div>
        ))}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isMyTurn || !input.trim()) return;
          dispatch({ type: 'SUBMIT', place: input });
          setInput('');
          inputRef.current?.focus();
        }}
      >
        <input
          ref={inputRef}
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={Boolean(view.winnerId)}
          placeholder={
            isMyTurn
              ? `Place starting with ${view.requiredLetter}...`
              : active
                ? `Waiting for ${active.nickname}...`
                : 'Match finished'
          }
          className={`flex-1 rounded-xl bg-slate-950 border px-3 py-2.5 text-sm text-white focus:outline-none transition ${
            isMyTurn ? 'border-cyan-400/80 focus:border-cyan-300' : 'border-slate-800 opacity-75'
          }`}
        />
        <button
          type="submit"
          disabled={!isMyTurn || !input.trim()}
          className="rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 px-4 text-sm font-black text-slate-950 cursor-pointer disabled:cursor-not-allowed transition"
        >
          Go
        </button>
      </form>

      {view.lastPlace && view.lastPlayerId !== myPlayerId && !view.winnerId && (
        <button
          type="button"
          onClick={() => dispatch({ type: 'DISPUTE' })}
          className="rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 py-2 text-xs font-bold text-amber-200 cursor-pointer"
        >
          ⚖️ Dispute &ldquo;{view.lastPlace}&rdquo;
        </button>
      )}

      <div className="flex flex-wrap gap-1 justify-center">
        {view.usedPlaces.slice(-14).map((p) => (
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
  tagline: 'Continents, countries, states & cities chain — Classic or Bomb Fuse!',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Name any continent, country, state, or city starting with the last letter of the previous answer.',
    'Lenient Mode accepts all real places; opponents can tap Dispute if someone tries nonsense!',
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
  getBotMove: getAtlasBotMove,
  getAutoMove: () => ({ type: 'TIMEOUT' }),
  renderBoard: AtlasBoard,
  renderSettings: AtlasSettings,
};
