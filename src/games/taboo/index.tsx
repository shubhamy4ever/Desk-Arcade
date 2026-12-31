import React, { useEffect, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { TABOO_PACKS } from '../../data/party-packs/partyPacks';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_TABOO_CONFIG,
  createInitialTabooState,
  formatTabooLog,
  projectTaboo,
  reduceTaboo,
  type TabooAction,
  type TabooConfig,
  type TabooState,
} from './logic';

const TabooSettings: React.FC<GameSettingsProps<TabooConfig>> = ({ config, onChange, disabled }) => (
  <div className="space-y-2 text-xs">
    <div className="flex gap-1.5">
      {(['silent', 'voice'] as const).map((m) => (
        <button
          key={m}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, mode: m })}
          className={`flex-1 rounded-xl border py-1.5 font-bold cursor-pointer ${
            config.mode === m ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {m === 'silent' ? 'Silent (Text)' : 'Hangout (Voice)'}
        </button>
      ))}
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-400">Turn Timer</span>
      <div className="flex gap-1">
        {([45, 60, 90] as const).map((s) => (
          <button
            key={s}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, timerSec: s })}
            className={`rounded-lg border px-2 py-1 font-bold cursor-pointer ${
              config.timerSec === s ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-slate-700 text-slate-400'
            }`}
          >
            {s}s
          </button>
        ))}
      </div>
    </div>
    <div className="flex flex-wrap gap-1">
      {Object.keys(TABOO_PACKS).map((p) => (
        <button
          key={p}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...config, packName: p })}
          className={`rounded-lg border px-2 py-1 font-bold cursor-pointer ${
            config.packName === p ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-400'
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  </div>
);

const TabooBoard: React.FC<GameBoardProps<ReturnType<typeof projectTaboo>, TabooAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const [clue, setClue] = useState('');
  const [secsLeft, setSecsLeft] = useState<number>(view.config.timerSec);
  const isGiver = view.giverId === myPlayerId;
  const me = view.players.find((p) => p.id === myPlayerId);
  const isSameTeam = Boolean(me && me.team === view.giverTeam);
  const isOpponent = Boolean(me && me.team !== view.giverTeam);

  useEffect(() => {
    if (view.winnerId) return;
    let lastTick = -1;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((view.turnDeadline - Date.now()) / 1000));
      setSecsLeft(rem);
      if (rem > 0 && rem <= 3 && rem !== lastTick) {
        lastTick = rem;
        playSfx('tick');
      }
      if (rem === 0 && lastTick !== 0) {
        lastTick = 0;
        playSfx('buzzer');
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [view.turnDeadline, view.winnerId]);

  useEffect(() => {
    if (!isOpponent) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        playSfx('buzzer');
        dispatch({ type: 'BUZZ' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpponent, dispatch]);

  const pct = Math.min(100, (secsLeft / view.config.timerSec) * 100);

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <span className={`rounded-xl border px-3 py-1 ${view.giverTeam === 0 ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-slate-800 bg-slate-900 text-cyan-300'}`}>
          Team A: {view.scores[0]}/10
        </span>
        <span className={`font-mono text-sm font-black ${secsLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-amber-300'}`}>
          ⏱ {secsLeft}s
        </span>
        <span className={`rounded-xl border px-3 py-1 ${view.giverTeam === 1 ? 'border-rose-400 bg-rose-500/20 text-rose-100' : 'border-slate-800 bg-slate-900 text-rose-300'}`}>
          Team B: {view.scores[1]}/10
        </span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
        <div
          className={`h-full w-full origin-left transition-transform duration-200 ${secsLeft <= 10 ? 'bg-rose-500' : 'bg-cyan-400'}`}
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
        />
      </div>

      <div className="text-center text-[11px] font-semibold text-slate-300">{view.lastBanner}</div>

      {view.canSeeCard && view.currentCard ? (
        <div className="glass-panel rounded-3xl p-5 border-2 border-rose-500/50 text-center space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
            {isGiver ? 'Describe this word (Avoid red words!)' : `Watch ${view.giverName} — BUZZ any slip!`}
          </div>
          <div className="text-3xl font-black text-white uppercase tracking-wide">{view.currentCard.word}</div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {view.currentCard.forbidden.map((f) => (
              <span key={f} className="rounded-xl bg-rose-500/20 border border-rose-500/50 px-2.5 py-1 text-xs font-black text-rose-200">
                {f}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-5 text-center space-y-2 border border-cyan-500/30">
          <div className="text-xs uppercase tracking-wider text-slate-400">
            {view.giverName} is giving clues — guess out loud or in chat!
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 min-h-[28px]">
            {view.clues.length === 0 ? (
              <span className="text-xs text-slate-600">Waiting for first clue…</span>
            ) : (
              view.clues.map((c, i) => (
                <span key={i} className="rounded-xl bg-slate-800 px-3 py-1 text-sm font-bold text-cyan-200">
                  {c}
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {isGiver && view.config.mode === 'silent' && !view.winnerId && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!clue.trim()) return;
            playSfx('tap');
            dispatch({ type: 'SEND_CLUE', text: clue });
            setClue('');
          }}
        >
          <input
            value={clue}
            onChange={(e) => setClue(e.target.value)}
            placeholder="Type clue (no forbidden words)..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-sm text-white"
          />
          <button type="submit" className="rounded-xl bg-cyan-400 hover:bg-cyan-300 px-4 text-sm font-black text-slate-950 cursor-pointer">
            Send
          </button>
        </form>
      )}

      <div className="flex gap-2">
        {isOpponent && !view.winnerId && (
          <button
            type="button"
            onClick={() => {
              playSfx('buzzer');
              dispatch({ type: 'BUZZ' });
            }}
            className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-500 py-3 text-sm font-black text-white cursor-pointer"
          >
            🚨 BUZZ! (−1) <kbd className="hidden sm:inline-block ml-1 rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
          </button>
        )}
        {isSameTeam && !view.winnerId && (
          <>
            <button
              type="button"
              onClick={() => {
                playSfx('score');
                dispatch({ type: 'GOT_IT' });
              }}
              className="flex-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 py-3 text-sm font-black text-slate-950 cursor-pointer"
            >
              Got It (+1)
            </button>
            <button
              type="button"
              onClick={() => {
                playSfx('tap');
                dispatch({ type: 'PASS' });
              }}
              className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-200 cursor-pointer"
            >
              Pass
            </button>
          </>
        )}
      </div>

      {(isHost || secsLeft === 0) && !view.winnerId && (
        <button
          type="button"
          onClick={() => {
            playSfx('countdown');
            dispatch({ type: 'NEXT_TURN' });
          }}
          className="w-full rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 py-2 text-xs font-black text-amber-200 cursor-pointer"
        >
          🔄 Rotate Clue-Giver / Next Turn
        </button>
      )}

      {view.history.length > 0 && (
        <div className="flex flex-wrap gap-1 justify-center">
          {view.history.map((h, i) => (
            <span
              key={i}
              className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                h.outcome === 'got-it'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : h.outcome === 'buzzed'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {h.outcome === 'got-it' ? '✓' : h.outcome === 'buzzed' ? '✗' : '→'} {h.word}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export const tabooPlugin: GamePlugin<
  TabooState,
  ReturnType<typeof projectTaboo>,
  TabooAction,
  TabooConfig
> = {
  id: 'taboo',
  name: 'Taboo',
  tagline: 'Describe the word without forbidden clues — Silent Text or Voice!',
  category: 'party',
  playStyle: 'both',
  avgMinutes: 5,
  supports2v2: true,
  passAndPlayReady: true,
  rulesSummary: [
    'Clue-giver and opposing team see the target word + 5 forbidden words.',
    'Silent mode auto-buzzes typed clues containing forbidden words (−1 pt & next card).',
    'Opponents can hit BUZZ! (−1) for spoken/slang slips. First team to 10 wins.',
  ],
  minPlayers: 4,
  maxPlayers: 10,
  icon: '🚫',
  accentColor: '#F43F5E',
  defaultConfig: DEFAULT_TABOO_CONFIG,
  createInitialState: createInitialTabooState,
  reduce: (s, a, id) => reduceTaboo(s, a, id),
  projectForPlayer: projectTaboo,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const giver = s.players[s.giverIndex];
    if (giver.id === botId) {
      return s.clues.length === 0
        ? { type: 'SEND_CLUE', text: 'think everyday object or concept' }
        : { type: 'GOT_IT' };
    }
    const me = s.players.find((p) => p.id === botId);
    if (me && me.team === giver.team) return { type: 'GOT_IT' };
    return null;
  },
  getAutoMove: (s) => (s.winnerId ? null : { type: 'PASS' }),
  formatLog: formatTabooLog,
  renderBoard: TabooBoard,
  renderSettings: TabooSettings,
};
