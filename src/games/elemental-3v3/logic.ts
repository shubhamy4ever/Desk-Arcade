import {
  CREATURES,
  TYPE_CHART,
  type CreatureDef,
  type StatusEffect,
} from '../../data/elemental/creatures';
import { shuffleCards } from '../../engines/cards/deck';
import type { RoomPlayer } from '../../types/protocol';

export interface ElementalConfig {
  mode: 'random' | 'draft';
}

export const DEFAULT_ELEMENTAL_CONFIG: ElementalConfig = { mode: 'random' };

export interface BattleCreature {
  def: CreatureDef;
  hp: number;
  status: StatusEffect;
}

export interface ElementalState {
  config: ElementalConfig;
  phase: 'draft' | 'battle' | 'finished';
  players: Array<{ id: string; nickname: string; color: string; emoji: string; team: BattleCreature[]; activeIdx: number }>;
  pendingActions: Record<string, { type: 'MOVE'; moveId: string } | { type: 'SWITCH'; index: number }>;
  turnLog: string[];
  winnerId: string | null;
  seq: number;
}

export type ElementalAction =
  | { type: 'DRAFT_PICK'; creatureId: string }
  | { type: 'MOVE'; moveId: string }
  | { type: 'SWITCH'; index: number };

function toBattle(def: CreatureDef): BattleCreature {
  return { def, hp: def.maxHp, status: null };
}

export function createInitialElementalState(
  roomPlayers: RoomPlayer[],
  config: ElementalConfig = DEFAULT_ELEMENTAL_CONFIG,
  rng: () => number = Math.random
): ElementalState {
  const safe: ElementalConfig = { ...DEFAULT_ELEMENTAL_CONFIG, ...config };
  const pair = roomPlayers.slice(0, 2);
  const shuffled = shuffleCards(CREATURES, rng);
  return {
    config: safe,
    phase: safe.mode === 'draft' ? 'draft' : 'battle',
    players: pair.map((p, i) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
      emoji: p.emoji,
      team: safe.mode === 'draft' ? [] : shuffled.slice(i * 3, i * 3 + 3).map(toBattle),
      activeIdx: 0,
    })),
    pendingActions: {},
    turnLog: [safe.mode === 'draft' ? 'Draft 3 creatures each!' : 'Teams assigned — choose your move!'],
    winnerId: null,
    seq: 0,
  };
}

function calcDamage(attacker: BattleCreature, defender: BattleCreature, moveIdx: number): { dmg: number; mult: number; moveName: string } {
  const move = attacker.def.moves[moveIdx] || attacker.def.moves[0];
  const mult = TYPE_CHART[move.type]?.[defender.def.type] ?? 1;
  const raw = ((attacker.def.atk * move.power) / Math.max(12, defender.def.def * 2.2)) * mult;
  return { dmg: Math.max(6, Math.round(raw)), mult, moveName: move.name };
}

export function reduceElemental(
  state: ElementalState,
  action: ElementalAction,
  senderPlayerId: string
): { state: ElementalState; error?: string } {
  if (state.phase === 'finished') return { state, error: 'Battle finished.' };
  const pIdx = state.players.findIndex((p) => p.id === senderPlayerId);
  if (pIdx === -1) return { state, error: 'Unknown player.' };

  if (action.type === 'DRAFT_PICK') {
    if (state.phase !== 'draft') return { state, error: 'Draft is over.' };
    if (state.players[pIdx].team.length >= 3) return { state, error: 'Your team is already full.' };
    const def = CREATURES.find((c) => c.id === action.creatureId);
    if (!def) return { state, error: 'Unknown creature.' };
    if (state.players[pIdx].team.some((t) => t.def.id === def.id)) {
      return { state, error: 'Already on your team.' };
    }
    const players = state.players.map((p, i) =>
      i === pIdx ? { ...p, team: [...p.team, toBattle(def)] } : p
    );
    const allFull = players.every((p) => p.team.length === 3);
    return {
      state: {
        ...state,
        players,
        phase: allFull ? 'battle' : 'draft',
        turnLog: allFull ? ['Teams locked — battle begins!'] : state.turnLog,
        seq: state.seq + 1,
      },
    };
  }

  if (state.phase !== 'battle') return { state, error: 'Finish drafting first.' };
  if (action.type === 'SWITCH') {
    const target = state.players[pIdx].team[action.index];
    if (!target || target.hp <= 0) return { state, error: 'Cannot switch to fainted creature.' };
  }

  const pendingActions = { ...state.pendingActions, [senderPlayerId]: action };
  const [p0, p1] = state.players;
  if (!pendingActions[p0.id] || !pendingActions[p1.id]) {
    return { state: { ...state, pendingActions, seq: state.seq + 1 } };
  }

  // Resolve simultaneous turn (higher speed acts first)
  const players = state.players.map((p) => ({
    ...p,
    team: p.team.map((c) => ({ ...c })),
  }));
  const log: string[] = [];

  const order =
    players[0].team[players[0].activeIdx].def.spd >= players[1].team[players[1].activeIdx].def.spd
      ? [0, 1]
      : [1, 0];

  for (const idx of order) {
    const me = players[idx];
    const opp = players[1 - idx];
    const act = pendingActions[me.id];
    const myMon = me.team[me.activeIdx];
    const oppMon = opp.team[opp.activeIdx];
    if (!myMon || myMon.hp <= 0 || !oppMon || oppMon.hp <= 0) continue;

    if (act.type === 'SWITCH') {
      me.activeIdx = act.index;
      log.push(`${me.nickname} switched to ${me.team[act.index].def.emoji} ${me.team[act.index].def.name}.`);
      continue;
    }

    const moveIdx = Math.max(0, myMon.def.moves.findIndex((m) => m.id === act.moveId));
    const move = myMon.def.moves[moveIdx];
    const { dmg, mult, moveName } = calcDamage(myMon, oppMon, moveIdx);
    oppMon.hp = Math.max(0, oppMon.hp - dmg);
    const eff = mult > 1 ? ' (Super!)' : mult < 1 ? ' (Weak)' : '';
    log.push(`${myMon.def.emoji} ${myMon.def.name} used ${moveName} for ${dmg}${eff}`);
    if (move.inflicts && !oppMon.status && oppMon.hp > 0 && Math.random() < (move.inflictChance ?? 0.3)) {
      oppMon.status = move.inflicts;
      log.push(`${oppMon.def.name} is afflicted with ${move.inflicts}!`);
    }
    if (oppMon.hp <= 0) {
      log.push(`${oppMon.def.name} fainted!`);
      const nextAlive = opp.team.findIndex((c) => c.hp > 0);
      if (nextAlive !== -1) opp.activeIdx = nextAlive;
    }
  }

  // End-of-turn status ticks
  for (const p of players) {
    const mon = p.team[p.activeIdx];
    if (mon && mon.hp > 0 && (mon.status === 'burn' || mon.status === 'poison')) {
      mon.hp = Math.max(0, mon.hp - 6);
      log.push(`${mon.def.name} took 6 ${mon.status} damage.`);
      if (mon.hp <= 0) {
        const nextAlive = p.team.findIndex((c) => c.hp > 0);
        if (nextAlive !== -1) p.activeIdx = nextAlive;
      }
    }
  }

  const p0Lost = players[0].team.every((c) => c.hp <= 0);
  const p1Lost = players[1].team.every((c) => c.hp <= 0);
  const winnerId = p1Lost ? players[0].id : p0Lost ? players[1].id : null;

  return {
    state: {
      ...state,
      players,
      pendingActions: {},
      turnLog: log.slice(-6),
      phase: winnerId ? 'finished' : 'battle',
      winnerId,
      seq: state.seq + 1,
    },
  };
}

export function projectElemental(state: ElementalState, playerId: string) {
  return {
    ...state,
    pendingActions: undefined,
    myLocked: Boolean(state.pendingActions[playerId]),
    lockedIds: Object.keys(state.pendingActions),
  };
}
