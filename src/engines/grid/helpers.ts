/**
 * Shared Grid Engine helpers reused across Wave 1 games (and future grid titles).
 */

export interface Coord {
  r: number;
  c: number;
}

export const ORTHO_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const ALL_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export function inBounds(rows: number, cols: number, r: number, c: number): boolean {
  return r >= 0 && r < rows && c >= 0 && c < cols;
}

export function coordKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function getOrthoNeighbors(rows: number, cols: number, r: number, c: number): Coord[] {
  const out: Coord[] = [];
  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(rows, cols, nr, nc)) out.push({ r: nr, c: nc });
  }
  return out;
}

export function getAllNeighbors(rows: number, cols: number, r: number, c: number): Coord[] {
  const out: Coord[] = [];
  for (const [dr, dc] of ALL_DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(rows, cols, nr, nc)) out.push({ r: nr, c: nc });
  }
  return out;
}

export function createGrid<T>(rows: number, cols: number, factory: (r: number, c: number) => T): T[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => factory(r, c))
  );
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Flood-fill returning all orthogonally connected coordinates matching `predicate`.
 */
export function floodFill(
  rows: number,
  cols: number,
  start: Coord,
  predicate: (r: number, c: number) => boolean
): Coord[] {
  if (!inBounds(rows, cols, start.r, start.c) || !predicate(start.r, start.c)) {
    return [];
  }
  const visited = new Set<string>([coordKey(start.r, start.c)]);
  const queue: Coord[] = [start];
  const result: Coord[] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    result.push(cur);
    for (const next of getOrthoNeighbors(rows, cols, cur.r, cur.c)) {
      const k = coordKey(next.r, next.c);
      if (!visited.has(k) && predicate(next.r, next.c)) {
        visited.add(k);
        queue.push(next);
      }
    }
  }
  return result;
}

/**
 * Generic BFS reachability check. Returns true if `isGoal(r, c)` is reachable from `start`.
 */
export function bfsCanReach(
  rows: number,
  cols: number,
  start: Coord,
  isGoal: (r: number, c: number) => boolean,
  getPassableNeighbors: (cur: Coord) => Coord[]
): boolean {
  if (isGoal(start.r, start.c)) return true;
  const visited = new Set<string>([coordKey(start.r, start.c)]);
  const queue: Coord[] = [start];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of getPassableNeighbors(cur)) {
      if (!inBounds(rows, cols, next.r, next.c)) continue;
      const k = coordKey(next.r, next.c);
      if (visited.has(k)) continue;
      if (isGoal(next.r, next.c)) return true;
      visited.add(k);
      queue.push(next);
    }
  }
  return false;
}

/**
 * Finds the first contiguous horizontal/vertical/diagonal run of length `targetLen`.
 */
export function findLineOfLength<T>(
  grid: T[][],
  matchValue: T,
  targetLen: number
): Coord[] | null {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const dirs: readonly [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== matchValue) continue;
      for (const [dr, dc] of dirs) {
        const line: Coord[] = [{ r, c }];
        for (let k = 1; k < targetLen; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (!inBounds(rows, cols, nr, nc) || grid[nr][nc] !== matchValue) break;
          line.push({ r: nr, c: nc });
        }
        if (line.length === targetLen) return line;
      }
    }
  }
  return null;
}

/**
 * Count completed full rows, full columns, and both main diagonals on a square boolean grid.
 */
export function countSquareLines(marked: boolean[][]): {
  total: number;
  rows: number[];
  cols: number[];
  diagMain: boolean;
  diagAnti: boolean;
} {
  const n = marked.length;
  const rows: number[] = [];
  const cols: number[] = [];

  for (let r = 0; r < n; r++) {
    if (marked[r].every(Boolean)) rows.push(r);
  }
  for (let c = 0; c < n; c++) {
    let ok = true;
    for (let r = 0; r < n; r++) {
      if (!marked[r][c]) {
        ok = false;
        break;
      }
    }
    if (ok) cols.push(c);
  }
  let diagMain = true;
  let diagAnti = true;
  for (let i = 0; i < n; i++) {
    if (!marked[i][i]) diagMain = false;
    if (!marked[i][n - 1 - i]) diagAnti = false;
  }
  return {
    total: rows.length + cols.length + (diagMain ? 1 : 0) + (diagAnti ? 1 : 0),
    rows,
    cols,
    diagMain,
    diagAnti,
  };
}

