import React, { useMemo, useState } from 'react';
import { Check, Shuffle, Sparkles, Trash2, Zap } from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  getPatternCells,
  type SchoolBingoAction,
  type SchoolBingoPublicView,
} from './logic';

export const SchoolBingoBoard: React.FC<
  GameBoardProps<SchoolBingoPublicView, SchoolBingoAction>
> = ({ view, myPlayerId, dispatch }) => {
  const [swapMode, setSwapMode] = useState(false);
  const [swapFirst, setSwapFirst] = useState<{ r: number; c: number } | null>(null);

  const playerMap = useMemo(
    () => new Map(view.players.map((p) => [p.id, p])),
    [view.players]
  );

  const myPlayer = playerMap.get(myPlayerId);
  const activePlayer = view.currentTurnPlayerId
    ? playerMap.get(view.currentTurnPlayerId) || null
    : null;
  const isMyTurn = view.phase === 'playing' && view.currentTurnPlayerId === myPlayerId;
  const lastCalled = view.calledNumbers[view.calledNumbers.length - 1] ?? null;

  const patternSet = useMemo(() => {
    if (view.config.variant !== 'pattern') return new Set<string>();
    return new Set(getPatternCells(view.config.pattern, view.size).map(([r, c]) => `${r},${c}`));
  }, [view.config.variant, view.config.pattern, view.size]);

  // Next unused number for manual tap-to-number setup
  const nextSetupNumber = useMemo(() => {
    const used = new Set<number>();
    for (const row of view.myGrid) {
      for (const v of row) {
        if (v !== null) used.add(v);
      }
    }
    for (let n = 1; n <= view.maxNumber; n++) {
      if (!used.has(n)) return n;
    }
    return null;
  }, [view.myGrid, view.maxNumber]);

  const isCellInCompletedLine = (r: number, c: number): boolean => {
    if (view.config.variant === 'pattern') return false;
    if (view.myLineInfo.rows.includes(r)) return true;
    if (view.myLineInfo.cols.includes(c)) return true;
    if (view.myLineInfo.diagMain && r === c) return true;
    if (view.myLineInfo.diagAnti && r + c === view.size - 1) return true;
    return false;
  };

  const handleCellTap = (r: number, c: number) => {
    const val = view.myGrid[r]?.[c];
    if (view.phase === 'setup') {
      if (view.myReady) return;
      if (val === null && nextSetupNumber !== null) {
        dispatch({ type: 'SET_CELL', r, c, value: nextSetupNumber });
      }
      return;
    }

    if (view.phase !== 'playing') return;

    if (swapMode) {
      if (val === null || view.myMarked[r]?.[c]) return;
      if (!swapFirst) {
        setSwapFirst({ r, c });
        return;
      }
      if (swapFirst.r === r && swapFirst.c === c) {
        setSwapFirst(null);
        return;
      }
      dispatch({ type: 'USE_SWAP', r1: swapFirst.r, c1: swapFirst.c, r2: r, c2: c });
      setSwapFirst(null);
      setSwapMode(false);
      return;
    }

    if (isMyTurn && val !== null && !view.myMarked[r]?.[c]) {
      dispatch({ type: 'CALL_NUMBER', number: val });
    }
  };

  const myLines = myPlayer?.linesCount ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-3 w-full max-w-md mx-auto px-3 pb-4 overflow-y-auto">
      {/* Phase / Turn Header */}
      {view.phase === 'setup' ? (
        <div className="glass-panel rounded-2xl p-3 space-y-2 border border-amber-400/35">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-amber-300">
              {view.myReady
                ? 'Waiting for other players...'
                : nextSetupNumber !== null
                  ? `Tap cell to place #${nextSetupNumber}`
                  : 'Board full — tap Ready!'}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {view.players.filter((p) => p.ready).length}/{view.players.length} ready
            </span>
          </div>
          {!view.myReady && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: 'AUTO_FILL' })}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 py-2 text-xs font-bold text-slate-100 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 text-amber-400" />
                Auto-Fill / Shuffle
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'CLEAR_GRID' })}
                className="rounded-xl border border-slate-700 bg-slate-900/70 hover:bg-slate-800 px-3 py-2 text-xs text-slate-300 cursor-pointer"
                aria-label="Clear board"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={nextSetupNumber !== null}
                onClick={() => dispatch({ type: 'READY' })}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500 py-2 text-xs font-black text-slate-950 cursor-pointer disabled:cursor-not-allowed"
              >
                <Check className="h-3.5 w-3.5" />
                Ready
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="rounded-3xl px-4 py-3 border flex items-center justify-between gap-3"
          style={{
            borderColor: `${activePlayer?.color || '#FBBF24'}66`,
            backgroundColor: `${activePlayer?.color || '#FBBF24'}14`,
          }}
        >
          <div className="min-w-0 space-y-1">
            <span className="block text-sm font-black truncate" style={{ color: activePlayer?.color || '#FBBF24' }}>
              {isMyTurn
                ? view.doubleCallRemaining > 1
                  ? `YOUR TURN (Double: ${view.doubleCallRemaining} left)`
                  : 'YOUR TURN — Tap a number!'
                : activePlayer
                  ? `${activePlayer.emoji} ${activePlayer.nickname}'s turn`
                  : 'Match complete'}
            </span>
            {view.calledNumbers.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] text-slate-500">Prev:</span>
                {view.calledNumbers.slice(-5, -1).reverse().map((n) => (
                  <span key={n} className="rounded bg-slate-950/70 border border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                    {n}
                  </span>
                ))}
              </div>
            )}
          </div>
          {lastCalled !== null && (
            <div
              key={`bingo_num_${lastCalled}`}
              className="flex flex-col items-center justify-center h-16 w-16 rounded-2xl bg-amber-400/20 border-2 border-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.3)] shrink-0 animate-pop-in"
            >
              <span className="text-[9px] uppercase font-bold tracking-wider text-amber-200 leading-none">
                Called
              </span>
              <span className="text-3xl font-black font-mono text-amber-100 leading-none mt-0.5">
                {lastCalled}
              </span>
            </div>
          )}
        </div>
      )}

      {/* B-I-N-G-O Letters */}
      {view.phase !== 'setup' && (
        <div className="flex items-center justify-center gap-1.5">
          {view.letters.map((ch, idx) => {
            const lit =
              view.config.variant === 'pattern'
                ? myPlayer?.patternComplete
                : idx < myLines;
            return (
              <div
                key={idx}
                className={`h-9 w-9 rounded-xl border flex items-center justify-center font-black text-sm transition ${
                  lit
                    ? view.config.variant === 'anti-bingo'
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
                      : 'bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                    : 'bg-slate-900/70 border-slate-800 text-slate-600'
                }`}
              >
                {ch}
              </div>
            );
          })}
        </div>
      )}

      {/* Secret Grid */}
      <div className="glass-panel rounded-2xl p-2">
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${view.size}, minmax(0, 1fr))` }}
        >
          {view.myGrid.map((row, r) =>
            row.map((val, c) => {
              const marked = view.myMarked[r]?.[c] ?? false;
              const inLine = marked && isCellInCompletedLine(r, c);
              const isPatternCell = patternSet.has(`${r},${c}`);
              const isSwapSelected = swapFirst?.r === r && swapFirst?.c === c;
              const clickable =
                (view.phase === 'setup' && !view.myReady && val === null) ||
                (view.phase === 'playing' && swapMode && !marked) ||
                (view.phase === 'playing' && isMyTurn && !marked);

              return (
                <button
                  key={`${r},${c}`}
                  type="button"
                  onClick={() => handleCellTap(r, c)}
                  disabled={!clickable}
                  className={`aspect-square rounded-xl border flex items-center justify-center font-black transition relative ${
                    view.size >= 7 ? 'text-xs' : view.size === 6 ? 'text-sm' : 'text-base'
                  } ${
                    isSwapSelected
                      ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100 ring-2 ring-cyan-400/50'
                      : inLine
                        ? 'border-amber-300/80 bg-amber-500/25 text-amber-200 line-through'
                        : marked
                          ? 'border-slate-700/70 bg-slate-800/80 text-slate-500 line-through'
                          : isPatternCell
                            ? 'border-amber-400/50 bg-amber-500/10 text-amber-100'
                            : 'border-slate-700/70 bg-slate-900/75 text-slate-100'
                  } ${clickable ? 'cursor-pointer hover:border-cyan-400/60 active:scale-95' : 'cursor-default'}`}
                >
                  {val ?? ''}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chaos Power-Ups */}
      {view.phase === 'playing' && view.config.chaosPowerUps && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!isMyTurn || view.myDoubleCallLeft <= 0 || view.doubleCallRemaining > 0}
            onClick={() => dispatch({ type: 'USE_DOUBLE_CALL' })}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/10 disabled:opacity-35 py-2 text-xs font-bold text-amber-200 cursor-pointer disabled:cursor-not-allowed"
          >
            <Zap className="h-3.5 w-3.5" />
            Double Call ({view.myDoubleCallLeft})
          </button>
          <button
            type="button"
            disabled={view.mySwapLeft <= 0}
            onClick={() => {
              setSwapMode((v) => !v);
              setSwapFirst(null);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed ${
              swapMode
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-cyan-400/50 bg-cyan-500/10 text-cyan-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {swapMode ? 'Tap 2 Uncrossed' : `Swap 2 (${view.mySwapLeft})`}
          </button>
        </div>
      )}

      {/* Rivals Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {view.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-1 text-[11px]"
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="max-w-[76px] truncate text-slate-200">{p.nickname}</span>
            {view.phase === 'setup' ? (
              <span className={p.ready ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                {p.ready ? 'Ready' : '...'}
              </span>
            ) : p.linesCount !== null ? (
              <span className="font-mono font-bold text-amber-300">
                {view.config.variant === 'pattern'
                  ? p.patternComplete
                    ? '✓'
                    : '—'
                  : `${p.linesCount}/${view.targetLines}`}
              </span>
            ) : (
              <span className="text-slate-500">?</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

