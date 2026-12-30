import React, { useEffect } from 'react';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_SNAKE_CONFIG,
  SNAKE_H,
  SNAKE_W,
  createInitialSnakeState,
  reduceSnakeBattle,
  type SnakeBattleAction,
  type SnakeBattleState,
  type SnakeConfig,
  type SnakeDir,
} from './logic';

const SnakeSettings: React.FC<GameSettingsProps<SnakeConfig>> = ({ config, onChange, disabled }) => (
  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs cursor-pointer">
    <span className="text-slate-200">Wrap Walls (off = solid death walls)</span>
    <input type="checkbox" disabled={disabled} checked={config.wrapWalls} onChange={(e) => onChange({ wrapWalls: e.target.checked })} className="accent-lime-400" />
  </label>
);

const SnakeBoard: React.FC<GameBoardProps<SnakeBattleState, SnakeBattleAction>> = ({ view, isHost, dispatch }) => {
  // Host drives fixed-tick authoritative arena
  useEffect(() => {
    if (!isHost || view.winnerId) return;
    const id = setInterval(() => dispatch({ type: 'TICK' }), 240);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, SnakeDir> = {
        ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
        ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
      };
      const dir = map[e.key];
      if (dir) dispatch({ type: 'DIR', dir });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const cellOwner = new Map<string, string>();
  for (const sn of view.snakes) {
    if (!sn.alive) continue;
    for (const seg of sn.body) cellOwner.set(`${seg.x},${seg.y}`, sn.color);
  }

  return (
    <div className="flex flex-1 flex-col items-center gap-3 w-full max-w-md mx-auto px-3 pb-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {view.snakes.map((s) => (
          <div key={s.id} className={`rounded-full border px-2.5 py-1 text-xs ${s.alive ? 'border-slate-700 bg-slate-900' : 'opacity-35 line-through'}`}>
            {s.emoji} {s.nickname}: <span className="font-mono font-bold text-white">{s.score}</span>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-1.5 w-full">
        <div className="grid gap-[1px]" style={{ gridTemplateColumns: `repeat(${SNAKE_W}, minmax(0, 1fr))` }}>
          {Array.from({ length: SNAKE_H }, (_, y) =>
            Array.from({ length: SNAKE_W }, (_, x) => {
              const color = cellOwner.get(`${x},${y}`);
              const isFood = view.food.x === x && view.food.y === y;
              return (
                <div
                  key={`${x},${y}`}
                  className="aspect-square rounded-[2px]"
                  style={{
                    backgroundColor: color || (isFood ? '#F43F5E' : '#0F172A'),
                    boxShadow: color ? `0 0 6px ${color}88` : isFood ? '0 0 8px #F43F5E' : undefined,
                  }}
                />
              );
            })
          )}
        </div>
      </div>

      {/* Touch D-Pad */}
      <div className="grid grid-cols-3 gap-1.5 w-36">
        <div />
        <button type="button" onClick={() => dispatch({ type: 'DIR', dir: 'up' })} className="h-10 rounded-xl bg-slate-800 text-sm font-black cursor-pointer">▲</button>
        <div />
        <button type="button" onClick={() => dispatch({ type: 'DIR', dir: 'left' })} className="h-10 rounded-xl bg-slate-800 text-sm font-black cursor-pointer">◀</button>
        <button type="button" onClick={() => dispatch({ type: 'DIR', dir: 'down' })} className="h-10 rounded-xl bg-slate-800 text-sm font-black cursor-pointer">▼</button>
        <button type="button" onClick={() => dispatch({ type: 'DIR', dir: 'right' })} className="h-10 rounded-xl bg-slate-800 text-sm font-black cursor-pointer">▶</button>
      </div>
    </div>
  );
};

export const snakeBattlePlugin: GamePlugin<SnakeBattleState, SnakeBattleState, SnakeBattleAction, SnakeConfig> = {
  id: 'snake-battle',
  name: 'Multiplayer Snake Battle',
  tagline: 'Real-time fixed-tick neon arena — wrap or solid-wall mode',
  category: 'grid',
  playStyle: 'silent',
  rulesSummary: [
    'Use arrow keys, WASD, or the touch D-Pad to steer.',
    'Eat food to grow. Avoid crashing into snakes (or walls when solid).',
    'Last snake alive wins!',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  icon: '🐍',
  accentColor: '#A3E635',
  defaultConfig: DEFAULT_SNAKE_CONFIG,
  createInitialState: createInitialSnakeState,
  reduce: (s, a, id) => reduceSnakeBattle(s, a, id),
  projectForPlayer: (s) => s,
  getWinnerId: (s) => s.winnerId,
  getBotMove: (s, botId) => {
    if (s.winnerId) return null;
    const me = s.snakes.find((sn) => sn.id === botId && sn.alive);
    if (!me || me.body.length === 0) return null;
    const head = me.body[0];
    const opp: Record<SnakeDir, SnakeDir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
    const deltas: Record<SnakeDir, [number, number]> = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    };
    const occupied = new Set(
      s.snakes.filter((sn) => sn.alive).flatMap((sn) => sn.body.map((b) => `${b.x},${b.y}`))
    );
    const dirs = (['up', 'down', 'left', 'right'] as SnakeDir[]).filter((d) => d !== opp[me.dir]);
    const scored = dirs
      .map((dir) => {
        const [dx, dy] = deltas[dir];
        let nx = head.x + dx;
        let ny = head.y + dy;
        if (s.config.wrapWalls) {
          nx = (nx + SNAKE_W) % SNAKE_W;
          ny = (ny + SNAKE_H) % SNAKE_H;
        } else if (nx < 0 || ny < 0 || nx >= SNAKE_W || ny >= SNAKE_H) {
          return { dir, score: -999 };
        }
        if (occupied.has(`${nx},${ny}`)) return { dir, score: -500 };
        const dist = Math.abs(s.food.x - nx) + Math.abs(s.food.y - ny);
        return { dir, score: -dist };
      })
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (!best || best.dir === me.dir) return null;
    return { type: 'DIR', dir: best.dir };
  },
  renderBoard: SnakeBoard,
  renderSettings: SnakeSettings,
};

