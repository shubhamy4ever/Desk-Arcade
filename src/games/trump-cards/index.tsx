import React, { useState } from 'react';
import { STARTER_TRUMP_PACKS, validateTrumpPack } from '../../data/trump-packs/packs';
import { parseJsonPackSafely } from '../../utils/jsonPack';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_TRUMP_CONFIG,
  createInitialTrumpState,
  projectTrump,
  reduceTrump,
  type TrumpAction,
  type TrumpConfig,
  type TrumpPublicView,
  type TrumpState,
} from './logic';

const TrumpSettings: React.FC<GameSettingsProps<TrumpConfig>> = ({ config, onChange, disabled }) => {
  const [rawJson, setRawJson] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const importPack = () => {
    const res = parseJsonPackSafely(rawJson, validateTrumpPack);
    if (!res.ok || !res.data) {
      setErr(res.error || 'Invalid pack.');
      return;
    }
    setErr(null);
    onChange({ packId: res.data.id, customPack: res.data });
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap gap-1.5">
        {STARTER_TRUMP_PACKS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ packId: p.id, customPack: null })}
            className={`rounded-xl border px-2.5 py-1.5 font-bold ${
              !config.customPack && config.packId === p.id
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      {!disabled && (
        <div className="space-y-1">
          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder='Optional custom JSON pack: {"name":"My Pack","statKeys":["A","B"],"cards":[...]}'
            rows={2}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2 text-[11px] font-mono text-slate-200"
          />
          {err && <div className="text-rose-400 text-[11px]">{err}</div>}
          {config.customPack && (
            <div className="text-emerald-400 text-[11px]">Loaded custom pack: {config.customPack.name}</div>
          )}
          <button
            type="button"
            onClick={importPack}
            className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 font-bold text-slate-200 cursor-pointer"
          >
            Load Custom JSON
          </button>
        </div>
      )}
    </div>
  );
};

const TrumpBoard: React.FC<GameBoardProps<TrumpPublicView, TrumpAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const active = view.players.find((p) => p.id === view.currentTurnPlayerId);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              p.id === view.currentTurnPlayerId ? 'border-amber-400 bg-slate-800' : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            {p.emoji} {p.nickname}: <span className="font-mono font-bold text-white">{p.cardCount}</span>
          </div>
        ))}
      </div>

      {view.lastReveal && (
        <div className="w-full rounded-2xl border border-slate-700 bg-slate-900/70 p-2.5 text-xs text-center text-cyan-200">
          Last: <strong>{view.lastReveal.statKey}</strong> — Won by{' '}
          <strong>{view.players.find((p) => p.id === view.lastReveal!.winnerId)?.nickname}</strong>
        </div>
      )}

      {view.myTopCard ? (
        <div className="glass-panel rounded-3xl p-5 w-full space-y-3 border border-amber-400/35">
          <div className="text-center">
            <div className="text-5xl mb-1">{view.myTopCard.emoji}</div>
            <div className="text-lg font-black text-white">{view.myTopCard.name}</div>
            <div className="text-[11px] text-slate-400">{view.packName}</div>
          </div>
          <div className="space-y-1.5">
            {view.statKeys.map((key) => (
              <button
                key={key}
                type="button"
                disabled={!isMyTurn}
                onClick={() => dispatch({ type: 'CALL_STAT', statKey: key })}
                className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-bold transition ${
                  isMyTurn
                    ? 'border-amber-400/50 bg-slate-900 hover:bg-amber-500/20 cursor-pointer'
                    : 'border-slate-800 bg-slate-900/50 cursor-default'
                }`}
              >
                <span className="text-slate-200">{key}</span>
                <span className="font-mono text-amber-300">{view.myTopCard!.stats[key]}</span>
              </button>
            ))}
          </div>
          <div className="text-xs text-center text-slate-400">
            {isMyTurn ? 'Tap a stat to clash!' : `Waiting for ${active?.nickname}...`}
          </div>
        </div>
      ) : (
        <div className="text-sm text-slate-400 py-8">Out of cards!</div>
      )}
    </div>
  );
};

export const trumpCardsPlugin: GamePlugin<
  TrumpState,
  TrumpPublicView,
  TrumpAction,
  TrumpConfig
> = {
  id: 'trump-cards',
  name: 'Trump Cards',
  tagline: 'Classic stat-clash cards with 3 starter packs + custom JSON loader',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'On your turn, tap your strongest stat on your top card.',
    'All players reveal simultaneously — highest value sweeps every card in the round.',
    'Supports Cricket, Ring Titans, Elemental Beasts & custom JSON packs.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '⚡',
  accentColor: '#F59E0B',
  defaultConfig: DEFAULT_TRUMP_CONFIG,
  createInitialState: createInitialTrumpState,
  reduce: (s, a, id) => reduceTrump(s, a, id),
  projectForPlayer: projectTrump,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.winnerId ? null : s.players[s.currentTurnIndex]?.id ?? null,
  getBotMove: (s, botId) => {
    const p = s.players[s.currentTurnIndex];
    if (!p || p.id !== botId || s.winnerId || p.deck.length === 0) return null;
    const top = p.deck[0];
    const best = [...s.statKeys].sort((a, b) => (top.stats[b] ?? 0) - (top.stats[a] ?? 0))[0];
    return { type: 'CALL_STAT', statKey: best };
  },
  getAutoMove: (s, id) => trumpCardsPlugin.getBotMove!(s, id),
  renderBoard: TrumpBoard,
  renderSettings: TrumpSettings,
};
