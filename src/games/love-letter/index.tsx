import React, { useState } from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  LL_META,
  createInitialLlState,
  formatLlLog,
  getLlBotMove,
  projectLlForPlayer,
  reduceLl,
  type LlAction,
  type LlPublicView,
  type LlRole,
  type LlState,
} from './logic';

const GUESS_ROLES: LlRole[] = ['priest', 'baron', 'handmaid', 'prince', 'king', 'countess', 'princess'];

const LlBoard: React.FC<GameBoardProps<LlPublicView, LlAction>> = ({ view, myPlayerId, isHost, dispatch }) => {
  const [selectedRole, setSelectedRole] = useState<LlRole | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const isMyTurn = view.phase === 'turn' && view.currentTurnPlayerId === myPlayerId;
  const targets = view.players.filter(
    (p) => !p.eliminated && !p.protected && (selectedRole === 'prince' ? true : p.id !== myPlayerId)
  );

  const handleCardTap = (role: LlRole) => {
    if (!isMyTurn) return;
    if (role === 'handmaid' || role === 'countess' || role === 'princess') {
      dispatch({ type: 'PLAY', role });
      setSelectedRole(null);
      setTargetId(null);
      return;
    }
    const valid = view.players.filter(
      (p) => !p.eliminated && !p.protected && (role === 'prince' ? true : p.id !== myPlayerId)
    );
    if (valid.length === 0) {
      dispatch({ type: 'PLAY', role });
      return;
    }
    setSelectedRole(role);
    setTargetId(valid.length === 1 ? valid[0].id : null);
  };

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl px-3.5 py-2.5 text-center text-xs font-bold text-rose-200 border border-rose-500/25">
        {view.lastBanner}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
        <span>Round {view.round} · First to 3 💌</span>
        <span>Deck: {view.deckCount} left</span>
      </div>

      {view.myPriestPeek && (
        <div className="rounded-2xl border border-violet-400/60 bg-violet-500/15 p-3 text-center text-xs font-bold text-violet-100">
          🔮 Secret Peek: {view.myPriestPeek.targetName} holds{' '}
          <span className="text-white">
            {LL_META[view.myPriestPeek.card].emoji} {LL_META[view.myPriestPeek.card].label} ({LL_META[view.myPriestPeek.card].value})
          </span>
        </div>
      )}

      {/* Players */}
      <div className="grid grid-cols-2 gap-2">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-2xl border p-2.5 text-xs ${
              p.eliminated
                ? 'opacity-40 line-through border-slate-800 bg-slate-950/60'
                : view.currentTurnPlayerId === p.id
                  ? 'bg-slate-800/90'
                  : 'border-slate-800 bg-slate-900/60'
            }`}
            style={view.currentTurnPlayerId === p.id && !p.eliminated ? { borderColor: p.color } : undefined}
          >
            <div className="flex justify-between font-bold">
              <span className="truncate" style={{ color: p.color }}>{p.emoji} {p.nickname}</span>
              <span>{'💌'.repeat(p.tokens)}</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {p.eliminated ? 'OUT' : p.protected ? '🛡️ Immune' : `${p.cardCount} card`}
            </div>
            {p.discards.length > 0 && (
              <div className="flex flex-wrap gap-0.5 mt-1 text-[10px]">
                {p.discards.map((d, i) => (
                  <span key={i} className="rounded bg-slate-950/70 px-1">{LL_META[d].emoji}{LL_META[d].value}</span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Target / Guard Guess Picker */}
      {selectedRole && (
        <div className="glass-panel rounded-2xl p-3 space-y-2 border border-amber-400/50">
          <div className="flex justify-between text-xs font-bold text-amber-200">
            <span>{LL_META[selectedRole].emoji} {LL_META[selectedRole].label}</span>
            <button type="button" onClick={() => { setSelectedRole(null); setTargetId(null); }} className="text-slate-400 cursor-pointer">Cancel</button>
          </div>
          {!targetId ? (
            <div className="flex flex-wrap gap-1.5">
              {targets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (selectedRole === 'guard') setTargetId(t.id);
                    else {
                      dispatch({ type: 'PLAY', role: selectedRole, targetPlayerId: t.id });
                      setSelectedRole(null);
                    }
                  }}
                  className="rounded-xl border px-3 py-2 text-xs font-bold bg-slate-800 cursor-pointer"
                  style={{ borderColor: t.color, color: t.color }}
                >
                  {t.emoji} {t.nickname}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {GUESS_ROLES.map((gr) => (
                <button
                  key={gr}
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'PLAY', role: 'guard', targetPlayerId: targetId, guessRole: gr });
                    setSelectedRole(null);
                    setTargetId(null);
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {LL_META[gr].emoji} {LL_META[gr].label} ({LL_META[gr].value})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* My Hand */}
      <div className="grid grid-cols-2 gap-2">
        {view.myHand.map((role, idx) => {
          const meta = LL_META[role];
          return (
            <button
              key={`${role}_${idx}`}
              type="button"
              disabled={!isMyTurn}
              onClick={() => handleCardTap(role)}
              className={`rounded-2xl border-2 p-3 text-left transition ${
                isMyTurn ? 'hover:brightness-125 active:scale-[0.97] cursor-pointer' : 'opacity-75 cursor-default'
              }`}
              style={{ borderColor: `${meta.color}99`, backgroundColor: `${meta.color}18` }}
            >
              <div className="flex justify-between items-center">
                <span className="text-2xl">{meta.emoji}</span>
                <span className="text-lg font-black font-mono text-white">{meta.value}</span>
              </div>
              <div className="text-sm font-black text-white mt-1">{meta.label}</div>
              <div className="text-[10px] text-slate-300 leading-snug">{meta.desc}</div>
            </button>
          );
        })}
      </div>

      {view.phase === 'round-over' && isHost && (
        <button type="button" onClick={() => dispatch({ type: 'NEXT_ROUND' })} className="w-full rounded-2xl bg-cyan-400 py-3 text-sm font-black text-slate-950 cursor-pointer">
          Deal Next Round
        </button>
      )}
    </div>
  );
};

export const loveLetterPlugin: GamePlugin<LlState, LlPublicView, LlAction, Record<string, never>> = {
  id: 'love-letter',
  name: 'Love Letter',
  tagline: 'Fast 16-card deduction duel — peek, guess & outlast!',
  category: 'cards',
  playStyle: 'silent',
  rulesSummary: [
    'Draw 1 card and play 1 of your 2 cards each turn.',
    'Use Guard to guess, Priest to peek, Baron to compare, Handmaid for immunity, Princess = highest (never discard!).',
    'First to win 3 round tokens wins.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '💌',
  accentColor: '#FB7185',
  defaultConfig: {},
  createInitialState: (players) => createInitialLlState(players),
  reduce: (s, a, id) => reduceLl(s, a, id),
  projectForPlayer: projectLlForPlayer,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) =>
    s.phase === 'turn' ? s.players[s.currentTurnIndex]?.id ?? null : null,
  getBotMove: getLlBotMove,
  getAutoMove: getLlBotMove,
  formatLog: (events) => formatLlLog(events),
  renderBoard: LlBoard,
};

