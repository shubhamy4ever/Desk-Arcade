import React from 'react';
import { CREATURES, TYPE_CHART, TYPE_COLOR } from '../../data/elemental/creatures';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_ELEMENTAL_CONFIG,
  createInitialElementalState,
  projectElemental,
  reduceElemental,
  type ElementalAction,
  type ElementalConfig,
  type ElementalState,
} from './logic';

const ElemSettings: React.FC<GameSettingsProps<ElementalConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex gap-2">
    {(['random', 'draft'] as const).map((mode) => (
      <button
        key={mode}
        type="button"
        disabled={disabled}
        onClick={() => onChange({ mode })}
        className={`flex-1 rounded-xl border py-2 text-xs font-bold ${
          config.mode === mode ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
        }`}
      >
        {mode === 'random' ? 'Random 3v3' : 'Draft Pick (3 each)'}
      </button>
    ))}
  </div>
);

const ElementalBoard: React.FC<
  GameBoardProps<ReturnType<typeof projectElemental>, ElementalAction>
> = ({ view, myPlayerId, dispatch }) => {
  const me = view.players.find((p) => p.id === myPlayerId)!;
  const opp = view.players.find((p) => p.id !== myPlayerId)!;

  if (view.phase === 'draft') {
    const picked = new Set(me.team.map((t) => t.def.id));
    return (
      <div className="flex flex-1 flex-col gap-3 w-full max-w-lg mx-auto px-3 pb-4 overflow-y-auto">
        <div className="text-center text-xs font-bold text-cyan-300">
          Draft your team ({me.team.length}/3)
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {CREATURES.map((c) => {
            const disabled = picked.has(c.id) || me.team.length >= 3;
            return (
              <button
                key={c.id}
                type="button"
                disabled={disabled}
                onClick={() => dispatch({ type: 'DRAFT_PICK', creatureId: c.id })}
                className={`rounded-xl border p-2 text-center transition ${
                  picked.has(c.id)
                    ? 'border-emerald-400 bg-emerald-500/20'
                    : 'border-slate-800 bg-slate-900/70 hover:border-cyan-400/60 cursor-pointer disabled:opacity-45'
                }`}
              >
                <div className="text-2xl">{c.emoji}</div>
                <div className="text-[11px] font-bold text-white truncate">{c.name}</div>
                <div className="text-[9px] uppercase font-bold" style={{ color: TYPE_COLOR[c.type] }}>
                  {c.type}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const myMon = me.team[me.activeIdx];
  const oppMon = opp.team[opp.activeIdx];

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      {/* Opponent Active */}
      <div className="glass-panel rounded-2xl p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">{oppMon.def.emoji} {oppMon.def.name}</span>
          <span className="font-mono text-slate-300">{oppMon.hp}/{oppMon.def.maxHp} HP</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full w-full origin-left transition-transform duration-200"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, oppMon.hp / oppMon.def.maxHp))})`,
              backgroundColor: TYPE_COLOR[oppMon.def.type],
            }}
          />
        </div>
        {oppMon.status && (
          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
            {oppMon.status}
          </span>
        )}
      </div>

      {/* Turn Log */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-2.5 space-y-0.5 text-[11px] text-slate-300">
        {view.turnLog.map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>

      {/* My Active */}
      <div className="glass-panel rounded-2xl p-3 space-y-1.5 border border-cyan-400/35">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">{myMon.def.emoji} {myMon.def.name}</span>
          <span className="font-mono text-cyan-200">{myMon.hp}/{myMon.def.maxHp} HP</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full w-full origin-left transition-transform duration-200"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, myMon.hp / myMon.def.maxHp))})`,
              backgroundColor: TYPE_COLOR[myMon.def.type],
            }}
          />
        </div>
      </div>

      {/* Moves */}
      <div className="grid grid-cols-2 gap-2">
        {myMon.def.moves.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={view.myLocked}
            onClick={() => dispatch({ type: 'MOVE', moveId: m.id })}
            className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 disabled:opacity-45 p-2.5 text-left transition cursor-pointer"
          >
            <div className="text-xs font-black text-white">{m.name}</div>
            <div className="text-[10px] font-bold uppercase" style={{ color: TYPE_COLOR[m.type] }}>
              {m.type} · {m.power} PWR
            </div>
          </button>
        ))}
      </div>

      {/* Switch bench */}
      <div className="flex gap-1.5">
        {me.team.map((t, idx) => (
          <button
            key={t.def.id}
            type="button"
            disabled={view.myLocked || idx === me.activeIdx || t.hp <= 0}
            onClick={() => dispatch({ type: 'SWITCH', index: idx })}
            className="flex-1 rounded-xl border border-slate-800 bg-slate-900/70 disabled:opacity-40 py-1.5 text-[11px] font-bold cursor-pointer"
          >
            {t.def.emoji} {t.hp}hp
          </button>
        ))}
      </div>

      {view.myLocked && (
        <div className="text-center text-xs text-cyan-300 font-semibold">
          Move locked — waiting for rival...
        </div>
      )}
    </div>
  );
};

export const elemental3v3Plugin: GamePlugin<
  ElementalState,
  ReturnType<typeof projectElemental>,
  ElementalAction,
  ElementalConfig
> = {
  id: 'elemental-3v3',
  name: '3v3 Elemental Battle',
  tagline: 'Fast Showdown-style duel with 18 original creatures & type chart',
  category: 'simultaneous',
  playStyle: 'silent',
  rulesSummary: [
    'Pick a move or switch simultaneously each turn; faster creature strikes first.',
    'Exploit Fire/Water/Leaf/Volt/Frost/Rock type strengths and status effects.',
    'KO all 3 rival creatures to win.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  icon: '🐉',
  accentColor: '#F97316',
  defaultConfig: DEFAULT_ELEMENTAL_CONFIG,
  createInitialState: createInitialElementalState,
  reduce: (s, a, id) => reduceElemental(s, a, id),
  projectForPlayer: projectElemental,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.phase === 'finished') return null;
    const me = s.players.find((p) => p.id === botId);
    const opp = s.players.find((p) => p.id !== botId);
    if (!me || !opp) return null;
    if (s.phase === 'draft') {
      if (me.team.length >= 3) return null;
      const picked = new Set(me.team.map((t) => t.def.id));
      const available = CREATURES.filter((c) => !picked.has(c.id));
      if (available.length === 0) return null;
      return {
        type: 'DRAFT_PICK',
        creatureId: available[Math.floor(Math.random() * available.length)].id,
      };
    }
    if (s.pendingActions[botId]) return null;
    const active = me.team[me.activeIdx];
    const oppActive = opp.team[opp.activeIdx];
    if (!active || active.hp <= 0) {
      const aliveIdx = me.team.findIndex((c) => c.hp > 0);
      return aliveIdx >= 0 ? { type: 'SWITCH', index: aliveIdx } : null;
    }
    const moves = active.def.moves;
    if (!moves.length) return null;
    // Prefer super-effective high-power move
    const best = [...moves].sort((a, b) => {
      const multA = oppActive ? TYPE_CHART[a.type]?.[oppActive.def.type] ?? 1 : 1;
      const multB = oppActive ? TYPE_CHART[b.type]?.[oppActive.def.type] ?? 1 : 1;
      return b.power * multB - a.power * multA;
    })[0];
    return { type: 'MOVE', moveId: best.id };
  },
  renderBoard: ElementalBoard,
  renderSettings: ElemSettings,
};
