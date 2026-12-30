export type ElementalType = 'fire' | 'water' | 'leaf' | 'volt' | 'frost' | 'rock';
export type StatusEffect = 'burn' | 'freeze' | 'shock' | 'poison' | null;

export interface CreatureMove {
  id: string;
  name: string;
  type: ElementalType;
  power: number;
  inflicts?: StatusEffect;
  inflictChance?: number;
}

export interface CreatureDef {
  id: string;
  name: string;
  emoji: string;
  type: ElementalType;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  moves: CreatureMove[];
}

export const TYPE_COLOR: Record<ElementalType, string> = {
  fire: '#F97316',
  water: '#38BDF8',
  leaf: '#4ADE80',
  volt: '#FACC15',
  frost: '#67E8F9',
  rock: '#A8A29E',
};

export const TYPE_CHART: Record<ElementalType, Partial<Record<ElementalType, number>>> = {
  fire: { leaf: 1.5, frost: 1.5, water: 0.7, rock: 0.7 },
  water: { fire: 1.5, rock: 1.5, leaf: 0.7, volt: 0.7 },
  leaf: { water: 1.5, rock: 1.5, fire: 0.7, frost: 0.7 },
  volt: { water: 1.5, frost: 1.2, rock: 0.7, leaf: 0.7 },
  frost: { leaf: 1.5, rock: 1.3, fire: 0.7, water: 0.7 },
  rock: { fire: 1.5, volt: 1.5, water: 0.7, leaf: 0.7 },
};

export const CREATURES: CreatureDef[] = [
  {
    id: 'emberfox', name: 'Emberfox', emoji: '🦊', type: 'fire', maxHp: 96, atk: 30, def: 14, spd: 26,
    moves: [
      { id: 'm1', name: 'Cinder Bite', type: 'fire', power: 26, inflicts: 'burn', inflictChance: 0.35 },
      { id: 'm2', name: 'Flame Dash', type: 'fire', power: 30 },
      { id: 'm3', name: 'Quick Claw', type: 'rock', power: 22 },
      { id: 'm4', name: 'Heat Wave', type: 'fire', power: 34, inflicts: 'burn', inflictChance: 0.2 },
    ],
  },
  {
    id: 'pyrodrake', name: 'Pyrodrake', emoji: '🐉', type: 'fire', maxHp: 112, atk: 33, def: 18, spd: 20,
    moves: [
      { id: 'm1', name: 'Magma Fang', type: 'fire', power: 32, inflicts: 'burn', inflictChance: 0.25 },
      { id: 'm2', name: 'Tail Slam', type: 'rock', power: 26 },
      { id: 'm3', name: 'Flare Burst', type: 'fire', power: 36 },
      { id: 'm4', name: 'Spark Horn', type: 'volt', power: 24 },
    ],
  },
  {
    id: 'blazebull', name: 'Blazebull', emoji: '🐂', type: 'fire', maxHp: 118, atk: 29, def: 20, spd: 17,
    moves: [
      { id: 'm1', name: 'Ember Charge', type: 'fire', power: 30 },
      { id: 'm2', name: 'Boulder Horn', type: 'rock', power: 28 },
      { id: 'm3', name: 'Ash Cloud', type: 'fire', power: 22, inflicts: 'burn', inflictChance: 0.5 },
      { id: 'm4', name: 'Stomp', type: 'rock', power: 24 },
    ],
  },
  {
    id: 'tidaltort', name: 'Tidaltort', emoji: '🐢', type: 'water', maxHp: 120, atk: 25, def: 22, spd: 14,
    moves: [
      { id: 'm1', name: 'Hydro Shell', type: 'water', power: 26 },
      { id: 'm2', name: 'Surge Wave', type: 'water', power: 32 },
      { id: 'm3', name: 'Chill Mist', type: 'frost', power: 22, inflicts: 'freeze', inflictChance: 0.25 },
      { id: 'm4', name: 'Rock Roll', type: 'rock', power: 24 },
    ],
  },
  {
    id: 'aquashark', name: 'Aquashark', emoji: '🦈', type: 'water', maxHp: 102, atk: 32, def: 16, spd: 25,
    moves: [
      { id: 'm1', name: 'Riptide Fang', type: 'water', power: 32 },
      { id: 'm2', name: 'Ice Fin', type: 'frost', power: 26 },
      { id: 'm3', name: 'Aqua Jet', type: 'water', power: 26 },
      { id: 'm4', name: 'Venom Tooth', type: 'leaf', power: 20, inflicts: 'poison', inflictChance: 0.45 },
    ],
  },
  {
    id: 'coralsquid', name: 'Coralsquid', emoji: '🦑', type: 'water', maxHp: 104, atk: 27, def: 18, spd: 22,
    moves: [
      { id: 'm1', name: 'Bubble Beam', type: 'water', power: 28 },
      { id: 'm2', name: 'Ink Dart', type: 'leaf', power: 22, inflicts: 'poison', inflictChance: 0.5 },
      { id: 'm3', name: 'Zap Tentacle', type: 'volt', power: 26, inflicts: 'shock', inflictChance: 0.25 },
      { id: 'm4', name: 'Tidal Crash', type: 'water', power: 34 },
    ],
  },
  {
    id: 'mossbear', name: 'Mossbear', emoji: '🐻', type: 'leaf', maxHp: 118, atk: 28, def: 20, spd: 15,
    moves: [
      { id: 'm1', name: 'Vine Slam', type: 'leaf', power: 30 },
      { id: 'm2', name: 'Spore Swipe', type: 'leaf', power: 22, inflicts: 'poison', inflictChance: 0.45 },
      { id: 'm3', name: 'Log Crush', type: 'rock', power: 28 },
      { id: 'm4', name: 'Briar Lash', type: 'leaf', power: 34 },
    ],
  },
  {
    id: 'thornowl', name: 'Thornowl', emoji: '🦉', type: 'leaf', maxHp: 98, atk: 29, def: 16, spd: 27,
    moves: [
      { id: 'm1', name: 'Razor Leaf', type: 'leaf', power: 28 },
      { id: 'm2', name: 'Toxic Quill', type: 'leaf', power: 22, inflicts: 'poison', inflictChance: 0.45 },
      { id: 'm3', name: 'Frost Gale', type: 'frost', power: 24 },
      { id: 'm4', name: 'Diving Peck', type: 'rock', power: 25 },
    ],
  },
  {
    id: 'fernstag', name: 'Fernstag', emoji: '🦌', type: 'leaf', maxHp: 106, atk: 27, def: 18, spd: 24,
    moves: [
      { id: 'm1', name: 'Antler Rush', type: 'leaf', power: 28 },
      { id: 'm2', name: 'Pollen Puff', type: 'leaf', power: 20, inflicts: 'poison', inflictChance: 0.5 },
      { id: 'm3', name: 'Pebble Kick', type: 'rock', power: 25 },
      { id: 'm4', name: 'Dew Splash', type: 'water', power: 24 },
    ],
  },
  {
    id: 'voltcat', name: 'Voltcat', emoji: '🐱', type: 'volt', maxHp: 94, atk: 31, def: 13, spd: 31,
    moves: [
      { id: 'm1', name: 'Spark Claw', type: 'volt', power: 28, inflicts: 'shock', inflictChance: 0.3 },
      { id: 'm2', name: 'Thunder Pounce', type: 'volt', power: 34 },
      { id: 'm3', name: 'Ember Tail', type: 'fire', power: 24 },
      { id: 'm4', name: 'Static Scratch', type: 'volt', power: 24, inflicts: 'shock', inflictChance: 0.4 },
    ],
  },
  {
    id: 'zapfalcon', name: 'Zapfalcon', emoji: '🦅', type: 'volt', maxHp: 98, atk: 30, def: 14, spd: 30,
    moves: [
      { id: 'm1', name: 'Volt Dive', type: 'volt', power: 32 },
      { id: 'm2', name: 'Bolt Feather', type: 'volt', power: 24, inflicts: 'shock', inflictChance: 0.35 },
      { id: 'm3', name: 'Frost Wing', type: 'frost', power: 24 },
      { id: 'm4', name: 'Sky Slam', type: 'rock', power: 26 },
    ],
  },
  {
    id: 'ampfrog', name: 'Ampfrog', emoji: '🐸', type: 'volt', maxHp: 102, atk: 27, def: 16, spd: 26,
    moves: [
      { id: 'm1', name: 'Shock Tongue', type: 'volt', power: 26, inflicts: 'shock', inflictChance: 0.35 },
      { id: 'm2', name: 'Ripple Hop', type: 'water', power: 26 },
      { id: 'm3', name: 'Storm Croak', type: 'volt', power: 32 },
      { id: 'm4', name: 'Moss Spit', type: 'leaf', power: 22 },
    ],
  },
  {
    id: 'frostwolf', name: 'Frostwolf', emoji: '🐺', type: 'frost', maxHp: 102, atk: 31, def: 16, spd: 26,
    moves: [
      { id: 'm1', name: 'Glacier Fang', type: 'frost', power: 30, inflicts: 'freeze', inflictChance: 0.25 },
      { id: 'm2', name: 'Ice Howl', type: 'frost', power: 26 },
      { id: 'm3', name: 'Hydro Snap', type: 'water', power: 24 },
      { id: 'm4', name: 'Spark Bite', type: 'volt', power: 24 },
    ],
  },
  {
    id: 'glacipeng', name: 'Glacipeng', emoji: '🐧', type: 'frost', maxHp: 108, atk: 26, def: 19, spd: 21,
    moves: [
      { id: 'm1', name: 'Snow Slide', type: 'frost', power: 28 },
      { id: 'm2', name: 'Freeze Beam', type: 'frost', power: 24, inflicts: 'freeze', inflictChance: 0.35 },
      { id: 'm3', name: 'Wave Peck', type: 'water', power: 26 },
      { id: 'm4', name: 'Crystal Toss', type: 'rock', power: 24 },
    ],
  },
  {
    id: 'cryomoth', name: 'Cryomoth', emoji: '🦋', type: 'frost', maxHp: 96, atk: 28, def: 15, spd: 28,
    moves: [
      { id: 'm1', name: 'Rime Dust', type: 'frost', power: 24, inflicts: 'freeze', inflictChance: 0.3 },
      { id: 'm2', name: 'Frost Pulse', type: 'frost', power: 32 },
      { id: 'm3', name: 'Leaf Flutter', type: 'leaf', power: 24 },
      { id: 'm4', name: 'Volt Dust', type: 'volt', power: 22, inflicts: 'shock', inflictChance: 0.3 },
    ],
  },
  {
    id: 'ironboar', name: 'Ironboar', emoji: '🐗', type: 'rock', maxHp: 122, atk: 30, def: 22, spd: 14,
    moves: [
      { id: 'm1', name: 'Quake Tusk', type: 'rock', power: 32 },
      { id: 'm2', name: 'Flame Gore', type: 'fire', power: 26 },
      { id: 'm3', name: 'Stone Wall', type: 'rock', power: 24 },
      { id: 'm4', name: 'Shock Ram', type: 'volt', power: 24 },
    ],
  },
  {
    id: 'cragcrab', name: 'Cragcrab', emoji: '🦀', type: 'rock', maxHp: 116, atk: 28, def: 23, spd: 16,
    moves: [
      { id: 'm1', name: 'Claw Crush', type: 'rock', power: 30 },
      { id: 'm2', name: 'Brine Pinch', type: 'water', power: 26 },
      { id: 'm3', name: 'Gravel Slam', type: 'rock', power: 32 },
      { id: 'm4', name: 'Frost Clamp', type: 'frost', power: 24 },
    ],
  },
  {
    id: 'sandscorp', name: 'Sandscorp', emoji: '🦂', type: 'rock', maxHp: 104, atk: 31, def: 18, spd: 23,
    moves: [
      { id: 'm1', name: 'Boulder Sting', type: 'rock', power: 28 },
      { id: 'm2', name: 'Venom Tail', type: 'leaf', power: 22, inflicts: 'poison', inflictChance: 0.5 },
      { id: 'm3', name: 'Cinder Snap', type: 'fire', power: 26 },
      { id: 'm4', name: 'Dust Strike', type: 'rock', power: 32 },
    ],
  },
];
