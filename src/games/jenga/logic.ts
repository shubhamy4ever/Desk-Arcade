import type { GameEvent, GameLogEntry, RoomPlayer } from '../../types/protocol';

export interface JengaConfig {
  layers: 12 | 14 | 16;
}

export const DEFAULT_JENGA_CONFIG: JengaConfig = { layers: 14 };

export interface JengaLayer {
  index: number; // 0 = bottom, layers-1 = top
  blocks: [boolean, boolean, boolean]; // left, center, right
}

export interface JengaState {
  config: JengaConfig;
  players: Array<{ id: string; nickname: string; color: string; emoji: string; pulls: number }>;
  currentTurnIndex: number;
  layers: JengaLayer[];
  wobble: number; // 0..100 (>= 100 collapses tower!)
  crashedById: string | null;
  lastBanner: string;
  lastPull: { layer: number; slot: number; riskAdded: number; style: 'steady' | 'quick' } | null;
  winnerId: string | null;
  seq: number;
}

export type JengaAction = {
  type: 'PULL_BLOCK';
  layer: number;
  slot: 0 | 1 | 2;
  style?: 'steady' | 'quick';
};

function makeEvent(seq: number, type: string, payload?: unknown): GameEvent {
  return { id: `jg_${seq}_${type}`, type, payload, timestamp: Date.now() };
}

export function blockPullRisk(layers: JengaLayer[], layerIdx: number, slot: 0 | 1 | 2): number {
  const layer = layers[layerIdx];
  if (!layer || !layer.blocks[slot]) return 100;
  const remaining = layer.blocks.filter(Boolean).length;
  const heightRatio = 1 - layerIdx / Math.max(1, layers.length); // lower layers carry more weight

  // Pulling the only block left on a layer instantly collapses the tower!
  if (remaining === 1) return 100;

  // Leaving only an outer edge block is very unstable
  if (remaining === 2) {
    const after: [boolean, boolean, boolean] = [...layer.blocks];
    after[slot] = false;
    const onlyEdgeLeft = (after[0] && !after[1] && !after[2]) || (!after[0] && !after[1] && after[2]);
    return Math.round((onlyEdgeLeft ? 34 : 18) + heightRatio * 18);
  }

  // Layer currently has all 3 blocks
  const isCenter = slot === 1;
  return Math.round((isCenter ? 7 : 12) + heightRatio * 10);
}

export function createInitialJengaState(
  roomPlayers: RoomPlayer[],
  config: JengaConfig = DEFAULT_JENGA_CONFIG
): JengaState {
  const safeLayers = config.layers === 12 || config.layers === 16 ? config.layers : 14;
  const players = roomPlayers.slice(0, 6).map((rp) => ({
    id: rp.playerId,
    nickname: rp.nickname,
    color: rp.color,
    emoji: rp.emoji,
    pulls: 0,
  }));
  const layers: JengaLayer[] = Array.from({ length: safeLayers }, (_, i) => ({
    index: i,
    blocks: [true, true, true],
  }));

  return {
    config: { layers: safeLayers },
    players,
    currentTurnIndex: 0,
    layers,
    wobble: 0,
    crashedById: null,
    lastBanner: `${players[0]?.nickname ?? 'Player'}'s turn — tap a block to pull!`,
    lastPull: null,
    winnerId: null,
    seq: 1,
  };
}

export function reduceJenga(
  state: JengaState,
  action: JengaAction,
  senderPlayerId: string,
  rng: () => number = Math.random
): { state: JengaState; events?: GameEvent[]; error?: string } {
  if (state.winnerId || state.crashedById) {
    return { state, error: 'Tower already collapsed!' };
  }
  const current = state.players[state.currentTurnIndex];
  if (!current || current.id !== senderPlayerId) {
    return { state, error: 'Wait for your turn.' };
  }
  if (action.type !== 'PULL_BLOCK') {
    return { state, error: 'Unknown action.' };
  }

  const topCompleteIdx = state.layers.length - 1;
  if (action.layer < 0 || action.layer >= topCompleteIdx) {
    return { state, error: 'Cannot pull from the very top layer!' };
  }
  const layer = state.layers[action.layer];
  if (!layer || !layer.blocks[action.slot]) {
    return { state, error: 'That block is already removed.' };
  }

  const style = action.style ?? 'steady';
  const baseRisk = blockPullRisk(state.layers, action.layer, action.slot);
  const jitter = Math.round((rng() - 0.35) * (style === 'quick' ? 14 : 6));
  const riskAdded = Math.max(2, Math.min(100, baseRisk + (style === 'quick' ? 4 : -2) + jitter));
  const nextWobble = Math.min(100, state.wobble + riskAdded);

  const nextLayers = state.layers.map((l, idx) => {
    if (idx !== action.layer) return l;
    const blocks: [boolean, boolean, boolean] = [...l.blocks];
    blocks[action.slot] = false;
    return { ...l, blocks };
  });

  const nextPlayers = state.players.map((p, idx) =>
    idx === state.currentTurnIndex ? { ...p, pulls: p.pulls + 1 } : p
  );
  const seq = state.seq + 1;

  if (nextWobble >= 100 || baseRisk >= 100) {
    // Tower collapsed! Winner is the previous player (or other player in 2p)
    const others = nextPlayers.filter((p) => p.id !== current.id);
    const winner = [...others].sort((a, b) => b.pulls - a.pulls)[0] ?? null;
    return {
      state: {
        ...state,
        layers: nextLayers,
        players: nextPlayers,
        wobble: 100,
        crashedById: current.id,
        winnerId: winner?.id ?? null,
        lastPull: { layer: action.layer, slot: action.slot, riskAdded, style },
        lastBanner: `💥 CRASH! ${current.nickname} toppled the tower!`,
        seq,
      },
      events: [makeEvent(seq, 'CRASH', { actorName: current.nickname, actorColor: current.color })],
    };
  }

  const nextIdx = (state.currentTurnIndex + 1) % state.players.length;
  return {
    state: {
      ...state,
      layers: nextLayers,
      players: nextPlayers,
      currentTurnIndex: nextIdx,
      wobble: nextWobble,
      lastPull: { layer: action.layer, slot: action.slot, riskAdded, style },
      lastBanner: `🧱 ${current.nickname} pulled Layer ${action.layer + 1} (+${riskAdded}% wobble). ${nextPlayers[nextIdx].nickname}'s turn!`,
      seq,
    },
    events: [makeEvent(seq, 'PULL', { actorName: current.nickname, actorColor: current.color, layer: action.layer + 1, riskAdded })],
  };
}

export function getJengaBotMove(state: JengaState, botId: string): JengaAction | null {
  if (state.winnerId || state.crashedById) return null;
  if (state.players[state.currentTurnIndex]?.id !== botId) return null;

  const candidates: Array<{ layer: number; slot: 0 | 1 | 2; risk: number }> = [];
  for (let l = 0; l < state.layers.length - 1; l++) {
    for (const s of [0, 1, 2] as const) {
      if (state.layers[l].blocks[s]) {
        candidates.push({ layer: l, slot: s, risk: blockPullRisk(state.layers, l, s) });
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.risk - b.risk);
  const topPool = candidates.slice(0, Math.min(4, candidates.length));
  const pick = topPool[Math.floor(Math.random() * topPool.length)];
  return { type: 'PULL_BLOCK', layer: pick.layer, slot: pick.slot, style: 'steady' };
}

export function formatJengaLog(events: GameEvent[]): GameLogEntry[] {
  return events.map((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    const actor = p.actorName as string | undefined;
    const actorColor = p.actorColor as string | undefined;
    if (e.type === 'CRASH') {
      return { id: e.id, text: `💥 ${actor} crashed the tower!`, tone: 'danger', actorName: actor, actorColor, timestamp: e.timestamp };
    }
    return {
      id: e.id,
      text: `🧱 ${actor} pulled Layer ${p.layer} (+${p.riskAdded}% wobble)`,
      tone: 'neutral',
      actorName: actor,
      actorColor,
      timestamp: e.timestamp,
    };
  });
}

