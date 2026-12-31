export interface MiniGolfRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MiniGolfHoleDef {
  id: number;
  name: string;
  tee: { x: number; y: number };
  cup: { x: number; y: number };
  walls: MiniGolfRect[];
  sand: MiniGolfRect[];
  water: MiniGolfRect[];
  boost?: { x: number; y: number; w: number; h: number; fx: number; fy: number };
  gate?: { x: number; y: number; w: number; h: number; ampY: number; speed: number };
}

export const MINIGOLF_HOLES: MiniGolfHoleDef[] = [
  {
    id: 1,
    name: 'Emerald Straight',
    tee: { x: 54, y: 120 },
    cup: { x: 266, y: 120 },
    walls: [],
    sand: [{ x: 130, y: 80, w: 50, h: 80 }],
    water: [],
    boost: { x: 90, y: 108, w: 32, h: 24, fx: 2.2, fy: 0 },
  },
  {
    id: 2,
    name: 'Center Pillar',
    tee: { x: 50, y: 185 },
    cup: { x: 270, y: 55 },
    walls: [{ x: 146, y: 74, w: 28, h: 96 }],
    sand: [{ x: 210, y: 145, w: 56, h: 48 }],
    water: [],
  },
  {
    id: 3,
    name: 'Lagoon Bank',
    tee: { x: 54, y: 60 },
    cup: { x: 268, y: 184 },
    walls: [{ x: 112, y: 112, w: 96, h: 18 }],
    sand: [],
    water: [{ x: 18, y: 150, w: 80, h: 72 }],
  },
  {
    id: 4,
    name: 'Moving Gate',
    tee: { x: 48, y: 120 },
    cup: { x: 270, y: 120 },
    walls: [],
    sand: [],
    water: [{ x: 190, y: 20, w: 46, h: 52 }],
    gate: { x: 148, y: 92, w: 18, h: 56, ampY: 46, speed: 1.8 },
  },
  {
    id: 5,
    name: 'Crown Finale',
    tee: { x: 46, y: 194 },
    cup: { x: 272, y: 48 },
    walls: [{ x: 110, y: 105, w: 100, h: 18 }],
    sand: [{ x: 215, y: 150, w: 60, h: 48 }],
    water: [{ x: 105, y: 18, w: 68, h: 44 }],
    gate: { x: 210, y: 78, w: 16, h: 48, ampY: 34, speed: 2.2 },
  },
];
