import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playSfx } from '../audio/sfxEngine';

export interface SplitCornerPlayer {
  playerId: string;
  nickname: string;
  color: string;
  emoji: string;
  label?: string;
}

interface SplitCornerTouchPadProps {
  players: SplitCornerPlayer[];
  onPress: (playerId: string) => void;
  onRelease?: (playerId: string) => void;
  disabled?: boolean;
  className?: string;
  buttonLabel?: string;
}

/**
 * Mode B Pass & Play: Independent multi-touch corner/edge zones for 2-4 players
 * on a single phone/tablet. Tracks PointerEvent.pointerId independently so all
 * players can tap or hold at the exact same millisecond without interfering.
 */
export const SplitCornerTouchPad: React.FC<SplitCornerTouchPadProps> = ({
  players,
  onPress,
  onRelease,
  disabled,
  className = '',
  buttonLabel = 'TAP',
}) => {
  const [activeIds, setActiveIds] = useState<Set<string>>(() => new Set());
  const pointerToPlayerRef = useRef<Map<number, string>>(new Map());
  const activeCountByPlayerRef = useRef<Map<string, number>>(new Map());

  const syncActiveSet = useCallback(() => {
    const next = new Set<string>();
    for (const [pid, count] of activeCountByPlayerRef.current.entries()) {
      if (count > 0) next.add(pid);
    }
    setActiveIds(next);
  }, []);

  const handlePointerDown = useCallback(
    (playerId: string, e: React.PointerEvent<HTMLButtonElement>) => {
      if (disabled) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
      pointerToPlayerRef.current.set(e.pointerId, playerId);
      const prev = activeCountByPlayerRef.current.get(playerId) ?? 0;
      activeCountByPlayerRef.current.set(playerId, prev + 1);
      syncActiveSet();
      if (prev === 0) {
        playSfx('tap');
        onPress(playerId);
      }
    },
    [disabled, onPress, syncActiveSet]
  );

  const handlePointerUpOrCancel = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const pid = pointerToPlayerRef.current.get(e.pointerId);
      if (!pid) return;
      pointerToPlayerRef.current.delete(e.pointerId);
      const prev = activeCountByPlayerRef.current.get(pid) ?? 1;
      const next = Math.max(0, prev - 1);
      activeCountByPlayerRef.current.set(pid, next);
      syncActiveSet();
      if (next === 0) {
        onRelease?.(pid);
      }
    },
    [onRelease, syncActiveSet]
  );

  useEffect(() => {
    return () => {
      pointerToPlayerRef.current.clear();
      activeCountByPlayerRef.current.clear();
    };
  }, []);

  const visible = players.slice(0, 4);
  const gridCols = visible.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 grid-rows-2';

  return (
    <div
      className={`grid ${gridCols} gap-2 select-none ${className}`}
      style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
    >
      {visible.map((player, idx) => {
        const isHeld = activeIds.has(player.playerId);
        const rotateTop =
          (visible.length === 2 && idx === 0) || (visible.length >= 3 && idx < 2);
        return (
          <button
            key={player.playerId}
            type="button"
            disabled={disabled}
            onPointerDown={(e) => handlePointerDown(player.playerId, e)}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onContextMenu={(e) => e.preventDefault()}
            className="relative flex flex-col items-center justify-center rounded-2xl border-2 px-3 py-4 font-black transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            style={{
              touchAction: 'none',
              backgroundColor: isHeld ? `${player.color}55` : `${player.color}1F`,
              borderColor: isHeld ? '#FFFFFF' : `${player.color}BB`,
              boxShadow: isHeld ? `0 0 24px ${player.color}99` : undefined,
              transform: rotateTop ? 'rotate(180deg)' : undefined,
            }}
          >
            <span className="text-xl leading-none">{player.emoji}</span>
            <span className="text-[11px] text-white/90 truncate max-w-full mt-1">
              {player.nickname}
            </span>
            <span
              className="text-xs font-black tracking-wider mt-0.5 uppercase"
              style={{ color: player.color }}
            >
              {player.label || buttonLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
};

