import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameBoardProps } from '../types';
import {
  getCriticalMass,
  type ChainCell,
  type ChainReactionAction,
  type ChainReactionPublicView,
  type ExplosionWave,
} from './logic';

function renderOrbs(count: number, color: string, isCritical: boolean) {
  if (count <= 0) return null;

  const orbStyle = (extra?: React.CSSProperties): React.CSSProperties => ({
    background: `radial-gradient(circle at 32% 30%, #ffffff 0%, ${color} 42%, ${color}99 100%)`,
    boxShadow: `0 0 10px ${color}aa, inset 0 -2px 4px rgba(0,0,0,0.45)`,
    ...extra,
  });

  if (count === 1) {
    return (
      <div className={`relative flex items-center justify-center w-full h-full ${isCritical ? 'animate-orb-wobble' : ''}`}>
        <span className="h-[46%] w-[46%] rounded-full animate-orb-pop" style={orbStyle()} />
      </div>
    );
  }

  if (count === 2) {
    return (
      <div
        className={`relative flex items-center justify-center w-full h-full ${
          isCritical ? 'animate-orb-wobble' : 'animate-orb-orbit'
        }`}
      >
        <span
          className="absolute h-[38%] w-[38%] rounded-full -translate-x-[36%]"
          style={orbStyle()}
        />
        <span
          className="absolute h-[38%] w-[38%] rounded-full translate-x-[36%]"
          style={orbStyle()}
        />
      </div>
    );
  }

  if (count === 3) {
    return (
      <div
        className={`relative flex items-center justify-center w-full h-full ${
          isCritical ? 'animate-orb-wobble' : 'animate-orb-orbit'
        }`}
      >
        <span
          className="absolute h-[34%] w-[34%] rounded-full -translate-y-[38%]"
          style={orbStyle()}
        />
        <span
          className="absolute h-[34%] w-[34%] rounded-full -translate-x-[38%] translate-y-[28%]"
          style={orbStyle()}
        />
        <span
          className="absolute h-[34%] w-[34%] rounded-full translate-x-[38%] translate-y-[28%]"
          style={orbStyle()}
        />
      </div>
    );
  }

  // 4+ orbs (rare simultaneous collision overflow)
  return (
    <div className="relative flex items-center justify-center w-full h-full animate-orb-wobble">
      <span className="absolute h-[32%] w-[32%] rounded-full -translate-x-[34%] -translate-y-[34%]" style={orbStyle()} />
      <span className="absolute h-[32%] w-[32%] rounded-full translate-x-[34%] -translate-y-[34%]" style={orbStyle()} />
      <span className="absolute h-[32%] w-[32%] rounded-full -translate-x-[34%] translate-y-[34%]" style={orbStyle()} />
      <span className="absolute h-[32%] w-[32%] rounded-full translate-x-[34%] translate-y-[34%]" style={orbStyle()} />
      <span className="relative z-10 text-[10px] font-black text-slate-950 drop-shadow">
        {count}
      </span>
    </div>
  );
}

export const ChainReactionBoard: React.FC<
  GameBoardProps<ChainReactionPublicView, ChainReactionAction>
> = ({ view, myPlayerId, dispatch, events }) => {
  const [displayGrid, setDisplayGrid] = useState<ChainCell[][]>(view.grid);
  const [explodingKeys, setExplodingKeys] = useState<Map<string, string>>(new Map());
  const [isAnimating, setIsAnimating] = useState(false);
  const lastEventIdRef = useRef<string | null>(null);
  const lastTurnAlertRef = useRef<number>(-1);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const playerMap = useMemo(
    () => new Map(view.players.map((p) => [p.id, p])),
    [view.players]
  );

  const activePlayer = view.currentTurnPlayerId
    ? playerMap.get(view.currentTurnPlayerId) || null
    : null;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId && !view.winnerId;

  // Gentle haptic turn notification (silent by default)
  useEffect(() => {
    if (isMyTurn && lastTurnAlertRef.current !== view.moveNumber) {
      lastTurnAlertRef.current = view.moveNumber;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
    }
  }, [isMyTurn, view.moveNumber]);

  // Clear pending wave timers on unmount
  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach(clearTimeout);
      timeoutsRef.current = [];
    };
  }, []);

  // Wave-by-wave staggered explosion animator
  useEffect(() => {
    const waveEvent = events.find((e) => e.type === 'CHAIN_WAVES');
    if (!waveEvent || waveEvent.id === lastEventIdRef.current) {
      if (!isAnimating) {
        setDisplayGrid(view.grid);
      }
      return;
    }

    lastEventIdRef.current = waveEvent.id;
    const payload = waveEvent.payload as { waves?: ExplosionWave[] } | undefined;
    const waves = payload?.waves || [];

    if (waves.length === 0) {
      setDisplayGrid(view.grid);
      return;
    }

    // Cancel any previous wave sequence
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];

    // Cap total animation duration smoothly so giant cascades feel crisp and snappy
    const stepMs = waves.length > 14 ? 95 : waves.length > 7 ? 130 : 175;
    setIsAnimating(true);

    waves.forEach((wave, idx) => {
      const t = setTimeout(() => {
        const blastMap = new Map<string, string>();
        for (const e of wave.exploding) {
          blastMap.set(`${e.r},${e.c}`, e.color);
        }
        setExplodingKeys(blastMap);
        setDisplayGrid(wave.grid);

        if (idx === waves.length - 1) {
          const doneTimer = setTimeout(() => {
            setExplodingKeys(new Map());
            setDisplayGrid(view.grid);
            setIsAnimating(false);
          }, stepMs + 40);
          timeoutsRef.current.push(doneTimer);
        }
      }, idx * stepMs);
      timeoutsRef.current.push(t);
    });
  }, [events, view.grid]);

  const handleCellTap = (r: number, c: number) => {
    if (!isMyTurn || isAnimating) return;
    const cell = displayGrid[r]?.[c];
    if (!cell) return;
    if (cell.ownerId !== null && cell.ownerId !== myPlayerId) return;
    dispatch({ type: 'PLACE_ORB', r, c });
  };

  const turnColor = activePlayer?.color || '#22D3EE';

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-3 w-full max-w-lg mx-auto px-2 pb-3 select-none">
      {/* Turn indicator + Live orb counts */}
      <div className="w-full space-y-2">
        <div
          className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 border transition-colors duration-300"
          style={{
            borderColor: `${turnColor}66`,
            backgroundColor: `${turnColor}14`,
            boxShadow: isMyTurn ? `0 0 24px ${turnColor}22` : 'none',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-3 w-3 rounded-full shrink-0 animate-turn-pulse"
              style={{ backgroundColor: turnColor, boxShadow: `0 0 10px ${turnColor}` }}
            />
            <span className="text-sm font-bold truncate" style={{ color: turnColor }}>
              {isMyTurn
                ? 'YOUR TURN'
                : activePlayer
                  ? `${activePlayer.emoji} ${activePlayer.nickname}'s turn`
                  : 'Resolving...'}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-400 shrink-0">
            Move #{view.moveNumber + 1}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 justify-center">
          {view.players.map((p) => {
            const active = p.id === view.currentTurnPlayerId;
            return (
              <div
                key={p.id}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border transition ${
                  p.eliminated
                    ? 'opacity-35 grayscale border-slate-800 bg-slate-900/40 line-through'
                    : active
                      ? 'bg-slate-900/90 font-semibold'
                      : 'border-slate-800/80 bg-slate-900/50 text-slate-300'
                }`}
                style={
                  active && !p.eliminated
                    ? { borderColor: `${p.color}99`, boxShadow: `0 0 12px ${p.color}28` }
                    : undefined
                }
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="max-w-[78px] truncate">{p.nickname}</span>
                <span className="font-mono text-[11px] text-slate-300">{p.orbCount}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid Board */}
      <div
        className="w-full rounded-2xl p-1.5 border transition-colors duration-300"
        style={{
          backgroundColor: '#090C12',
          borderColor: `${turnColor}55`,
          boxShadow: `0 0 36px ${turnColor}14, inset 0 0 24px rgba(0,0,0,0.6)`,
        }}
      >
        <div
          className="grid gap-[2px] w-full"
          style={{
            gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))`,
          }}
        >
          {displayGrid.map((row, r) =>
            row.map((cell, c) => {
              const key = `${r},${c}`;
              const owner = cell.ownerId ? playerMap.get(cell.ownerId) : null;
              const crit = getCriticalMass(view.rows, view.cols, r, c);
              const isCritical = cell.count > 0 && cell.count === crit - 1;
              const blastColor = explodingKeys.get(key);
              const isLastMove =
                view.lastMove?.r === r && view.lastMove?.c === c;
              const canTap =
                isMyTurn &&
                !isAnimating &&
                (cell.ownerId === null || cell.ownerId === myPlayerId);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCellTap(r, c)}
                  disabled={!canTap}
                  aria-label={`Cell row ${r + 1} column ${c + 1}`}
                  className={`relative aspect-square rounded-[6px] flex items-center justify-center transition-colors duration-150 ${
                    blastColor ? 'animate-cell-explode z-10' : ''
                  } ${
                    canTap
                      ? 'cursor-pointer hover:bg-slate-800/80 active:scale-95'
                      : 'cursor-default'
                  }`}
                  style={{
                    backgroundColor: blastColor
                      ? `${blastColor}33`
                      : owner
                        ? `${owner.color}12`
                        : '#111620',
                    border: isLastMove && owner
                      ? `1px solid ${owner.color}88`
                      : `1px solid ${turnColor}22`,
                    ['--blast-color' as string]: blastColor || turnColor,
                  }}
                >
                  {owner && cell.count > 0 && renderOrbs(cell.count, owner.color, isCritical)}
                  {isCritical && owner && (
                    <span
                      className="pointer-events-none absolute inset-0 rounded-[5px] opacity-35"
                      style={{
                        boxShadow: `inset 0 0 8px ${owner.color}55`,
                      }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Tiny Legend / Hint */}
      <div className="flex items-center justify-between w-full px-1 text-[11px] text-slate-500">
        <span>Corners: 2 · Edges: 3 · Center: 4</span>
        <span>{isAnimating ? 'Chain reacting...' : isMyTurn ? 'Tap empty or your cell' : 'Waiting for move'}</span>
      </div>
    </div>
  );
};

