import React from 'react';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialMafiaState,
  projectMafia,
  reduceMafia,
  type MafiaAction,
  type MafiaState,
} from './logic';

const MafiaBoard: React.FC<GameBoardProps<ReturnType<typeof projectMafia>, MafiaAction>> = ({ view, myPlayerId, dispatch }) => {
  const me = view.players.find((p) => p.id === myPlayerId);
  const acted = view.actedIds.includes(myPlayerId);
  const canNightAct = view.phase === 'night' && me?.alive && view.myRole !== 'villager' && !acted;
  const canVote = view.phase === 'day-vote' && me?.alive && !acted;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="glass-panel rounded-2xl p-4 text-center space-y-1">
        <div className="text-[11px] uppercase tracking-wider text-slate-400">
          {view.phase === 'night' ? `Night ${view.day}` : `Day ${view.day}`}
        </div>
        <div className="text-xl font-black text-rose-300 uppercase">Your Role: {view.myRole}</div>
        <div className="text-xs text-slate-300">{view.lastBanner}</div>
        {view.detectiveResult && (
          <div className="text-xs font-bold text-cyan-300 pt-1">🔍 {view.detectiveResult}</div>
        )}
      </div>

      <div className="space-y-1.5">
        {view.players.map((p) => (
          <div key={p.id} className={`glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs ${!p.alive ? 'opacity-40 line-through' : ''}`}>
            <span className="font-bold" style={{ color: p.color }}>
              {p.emoji} {p.nickname} {p.role ? `(${p.role})` : ''}
            </span>
            {(canNightAct || canVote) && p.alive && p.id !== myPlayerId && (
              <button
                type="button"
                onClick={() => dispatch({ type: view.phase === 'night' ? 'NIGHT_ACT' : 'VOTE', targetPlayerId: p.id })}
                className="rounded-lg bg-rose-500/80 hover:bg-rose-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                {view.phase === 'night'
                  ? view.myRole === 'mafia'
                    ? 'Eliminate'
                    : view.myRole === 'doctor'
                      ? 'Save'
                      : 'Inspect'
                  : 'Vote Out'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const hostelMafiaPlugin: GamePlugin<MafiaState, ReturnType<typeof projectMafia>, MafiaAction, Record<string, never>> = {
  id: 'hostel-mafia',
  name: 'Hostel Mafia',
  tagline: 'Private night actions (Mafia/Doctor/Detective) + day vote elimination',
  category: 'party',
  playStyle: 'silent',
  rulesSummary: [
    'Night: Mafia picks a target, Doctor saves someone, Detective inspects one player.',
    'Day: discuss via room chat & vote out a suspect.',
    'Strict role projection keeps everyone’s secret role hidden.',
  ],
  minPlayers: 4,
  maxPlayers: 10,
  icon: '🌙',
  accentColor: '#F43F5E',
  defaultConfig: {},
  createInitialState: (players) => createInitialMafiaState(players),
  reduce: (s, a, id) => reduceMafia(s, a, id),
  projectForPlayer: projectMafia,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    const me = s.players.find((p) => p.id === botId);
    if (!me || !me.alive || s.phase === 'finished') return null;
    if (s.phase === 'night') {
      if (me.role === 'villager' || s.nightActions[botId]) return null;
      const targets = s.players.filter((p) => p.alive && (me.role === 'doctor' || p.id !== botId));
      if (targets.length === 0) return null;
      return { type: 'NIGHT_ACT', targetPlayerId: targets[(s.day + botId.length) % targets.length].id };
    }
    if (s.phase === 'day-vote' && !s.votes[botId]) {
      const targets = s.players.filter((p) => p.alive && p.id !== botId);
      if (targets.length === 0) return null;
      return { type: 'VOTE', targetPlayerId: targets[(s.day + botId.length) % targets.length].id };
    }
    return null;
  },
  describeAction: (prev, action, next) => {
    if (action.type === 'NIGHT_ACT') {
      if (prev.phase === 'night' && next.phase === 'day-vote') {
        return { verb: next.lastBanner || 'Night resolved — daybreak!', tone: next.lastBanner?.includes('eliminated') ? 'danger' : 'good' };
      }
      return { verb: 'locked a night action', tone: 'special' };
    }
    if (action.type === 'VOTE') {
      if (prev.phase === 'day-vote' && next.phase !== 'day-vote') {
        return { verb: next.lastBanner || 'Vote tallied', tone: next.lastBanner?.includes('tied') ? 'special' : 'danger' };
      }
      return { verb: 'cast a vote', tone: 'neutral' };
    }
    return null;
  },
  renderBoard: MafiaBoard,
};

