import type { ValidationResult } from '../../utils/jsonPack';

export interface TrumpCard {
  id: string;
  name: string;
  emoji: string;
  stats: Record<string, number>;
}

export interface TrumpPack {
  id: string;
  name: string;
  statKeys: string[];
  cards: TrumpCard[];
}

export const STARTER_TRUMP_PACKS: TrumpPack[] = [
  {
    id: 'cricket-archetypes',
    name: 'Cricket Legends',
    statKeys: ['Power', 'Timing', 'Speed', 'Clutch'],
    cards: [
      { id: 'cr1', name: 'The Wall', emoji: '🧱', stats: { Power: 72, Timing: 98, Speed: 62, Clutch: 96 } },
      { id: 'cr2', name: 'Finisher X', emoji: '🚁', stats: { Power: 95, Timing: 88, Speed: 84, Clutch: 99 } },
      { id: 'cr3', name: 'Yorker King', emoji: '🎯', stats: { Power: 68, Timing: 82, Speed: 96, Clutch: 94 } },
      { id: 'cr4', name: 'Opening Storm', emoji: '⚡', stats: { Power: 97, Timing: 91, Speed: 79, Clutch: 80 } },
      { id: 'cr5', name: 'Spin Wizard', emoji: '🌀', stats: { Power: 58, Timing: 85, Speed: 71, Clutch: 92 } },
      { id: 'cr6', name: 'Captain Cool', emoji: '🧊', stats: { Power: 86, Timing: 90, Speed: 78, Clutch: 98 } },
      { id: 'cr7', name: 'Express Pace', emoji: '🚀', stats: { Power: 75, Timing: 65, Speed: 99, Clutch: 84 } },
      { id: 'cr8', name: 'Mr 360', emoji: '🔄', stats: { Power: 93, Timing: 96, Speed: 89, Clutch: 91 } },
      { id: 'cr9', name: 'All-Rounder', emoji: '🔥', stats: { Power: 88, Timing: 82, Speed: 86, Clutch: 87 } },
      { id: 'cr10', name: 'Swing Ace', emoji: '🌊', stats: { Power: 64, Timing: 79, Speed: 91, Clutch: 89 } },
      { id: 'cr11', name: 'Cover Drive', emoji: '🏏', stats: { Power: 82, Timing: 99, Speed: 80, Clutch: 90 } },
      { id: 'cr12', name: 'Slip Hawk', emoji: '🦅', stats: { Power: 60, Timing: 84, Speed: 93, Clutch: 86 } },
    ],
  },
  {
    id: 'wrestling-archetypes',
    name: 'Ring Titans',
    statKeys: ['Strength', 'Agility', 'Showmanship', 'Stamina'],
    cards: [
      { id: 'wr1', name: 'Iron Titan', emoji: '🏋️', stats: { Strength: 98, Agility: 58, Showmanship: 82, Stamina: 85 } },
      { id: 'wr2', name: 'Sky Flyer', emoji: '🦅', stats: { Strength: 66, Agility: 99, Showmanship: 92, Stamina: 88 } },
      { id: 'wr3', name: 'The Phenom', emoji: '🌑', stats: { Strength: 91, Agility: 74, Showmanship: 98, Stamina: 95 } },
      { id: 'wr4', name: 'Tech Master', emoji: '🧠', stats: { Strength: 78, Agility: 89, Showmanship: 76, Stamina: 96 } },
      { id: 'wr5', name: 'Showstopper', emoji: '✨', stats: { Strength: 74, Agility: 93, Showmanship: 99, Stamina: 91 } },
      { id: 'wr6', name: 'Suplex Giant', emoji: '🐻', stats: { Strength: 96, Agility: 68, Showmanship: 79, Stamina: 82 } },
      { id: 'wr7', name: 'Mic Boss', emoji: '🎤', stats: { Strength: 84, Agility: 78, Showmanship: 97, Stamina: 86 } },
      { id: 'wr8', name: 'Mat Shark', emoji: '🦈', stats: { Strength: 88, Agility: 86, Showmanship: 71, Stamina: 93 } },
      { id: 'wr9', name: 'Masked Rebel', emoji: '🎭', stats: { Strength: 70, Agility: 97, Showmanship: 90, Stamina: 90 } },
      { id: 'wr10', name: 'Corner Viper', emoji: '🐍', stats: { Strength: 82, Agility: 84, Showmanship: 88, Stamina: 89 } },
      { id: 'wr11', name: 'Powerhouse', emoji: '💥', stats: { Strength: 95, Agility: 62, Showmanship: 85, Stamina: 79 } },
      { id: 'wr12', name: 'Iron Lung', emoji: '🛡️', stats: { Strength: 81, Agility: 80, Showmanship: 77, Stamina: 99 } },
    ],
  },
  {
    id: 'elemental-monsters',
    name: 'Elemental Beasts',
    statKeys: ['Attack', 'Defense', 'Speed', 'Mystic'],
    cards: [
      { id: 'em1', name: 'Pyrolynx', emoji: '🔥', stats: { Attack: 92, Defense: 68, Speed: 89, Mystic: 84 } },
      { id: 'em2', name: 'Aquarion', emoji: '💧', stats: { Attack: 78, Defense: 90, Speed: 74, Mystic: 91 } },
      { id: 'em3', name: 'Voltfang', emoji: '⚡', stats: { Attack: 86, Defense: 64, Speed: 98, Mystic: 80 } },
      { id: 'em4', name: 'Terrax', emoji: '🪨', stats: { Attack: 94, Defense: 98, Speed: 52, Mystic: 69 } },
      { id: 'em5', name: 'Galewing', emoji: '🌪️', stats: { Attack: 75, Defense: 72, Speed: 96, Mystic: 88 } },
      { id: 'em6', name: 'Frostbite', emoji: '❄️', stats: { Attack: 83, Defense: 88, Speed: 70, Mystic: 93 } },
      { id: 'em7', name: 'Solaris', emoji: '☀️', stats: { Attack: 90, Defense: 79, Speed: 85, Mystic: 96 } },
      { id: 'em8', name: 'Umbrafox', emoji: '🌑', stats: { Attack: 88, Defense: 67, Speed: 92, Mystic: 90 } },
      { id: 'em9', name: 'Mossguard', emoji: '🌿', stats: { Attack: 72, Defense: 95, Speed: 58, Mystic: 85 } },
      { id: 'em10', name: 'Ironclad', emoji: '🛡️', stats: { Attack: 84, Defense: 97, Speed: 60, Mystic: 70 } },
      { id: 'em11', name: 'Prismorb', emoji: '💎', stats: { Attack: 76, Defense: 86, Speed: 81, Mystic: 98 } },
      { id: 'em12', name: 'Quakeboar', emoji: '🌋', stats: { Attack: 96, Defense: 85, Speed: 66, Mystic: 74 } },
    ],
  },
];

export function validateTrumpPack(parsed: unknown): ValidationResult<TrumpPack> {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Pack must be a JSON object.' };
  }
  const obj = parsed as Partial<TrumpPack>;
  if (!obj.name || typeof obj.name !== 'string') {
    return { ok: false, error: 'Pack requires a string "name".' };
  }
  if (!Array.isArray(obj.statKeys) || obj.statKeys.length < 2 || obj.statKeys.some((k) => typeof k !== 'string')) {
    return { ok: false, error: 'Pack requires at least 2 string "statKeys".' };
  }
  if (!Array.isArray(obj.cards) || obj.cards.length < 4) {
    return { ok: false, error: 'Pack requires at least 4 cards.' };
  }
  const cards: TrumpCard[] = [];
  for (let i = 0; i < obj.cards.length; i++) {
    const c = obj.cards[i] as Partial<TrumpCard>;
    if (!c || typeof c.name !== 'string' || !c.stats || typeof c.stats !== 'object') {
      return { ok: false, error: `Card #${i + 1} needs a string "name" and numeric "stats".` };
    }
    const stats: Record<string, number> = {};
    for (const key of obj.statKeys) {
      const val = Number((c.stats as Record<string, unknown>)[key]);
      if (!Number.isFinite(val)) {
        return { ok: false, error: `Card "${c.name}" is missing numeric stat "${key}".` };
      }
      stats[key] = val;
    }
    cards.push({
      id: typeof c.id === 'string' && c.id ? c.id : `custom_${i}`,
      name: c.name.trim().slice(0, 24),
      emoji: typeof c.emoji === 'string' && c.emoji ? c.emoji : '⭐',
      stats,
    });
  }
  return {
    ok: true,
    data: {
      id: typeof obj.id === 'string' && obj.id ? obj.id : `custom_${Date.now()}`,
      name: obj.name.trim().slice(0, 28),
      statKeys: obj.statKeys.map((k) => k.trim()),
      cards,
    },
  };
}
