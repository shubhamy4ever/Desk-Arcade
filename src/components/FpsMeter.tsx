import React, { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';

/**
 * Zero-re-render FPS, max frame-time (ms), and dropped-frame meter.
 * Updates DOM textContent directly via a ref inside requestAnimationFrame
 * so enabling diagnostics NEVER adds React render overhead.
 */
export const FpsMeter: React.FC = React.memo(() => {
  const show = useGameStore((s) => s.showFpsMeter);
  const textRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!show) return;
    let rafId = 0;
    let last = performance.now();
    const samples: number[] = [];
    let droppedFrames = 0;
    let updates = 0;

    const tick = (now: number) => {
      const dtMs = now - last;
      last = now;
      if (dtMs > 0 && dtMs < 500) {
        samples.push(dtMs);
        if (samples.length > 30) samples.shift();
        if (dtMs > 22) droppedFrames += 1;
        updates += 1;

        if (updates % 6 === 0 && textRef.current && samples.length > 0) {
          let sum = 0;
          let maxDt = 0;
          for (let i = 0; i < samples.length; i++) {
            sum += samples[i];
            if (samples[i] > maxDt) maxDt = samples[i];
          }
          const avgDt = sum / samples.length;
          const fps = Math.round(1000 / Math.max(1, avgDt));
          textRef.current.textContent = `${fps} FPS · max ${maxDt.toFixed(1)}ms · drop ${droppedFrames}`;
          textRef.current.style.color =
            fps >= 55 ? '#34D399' : fps >= 40 ? '#FBBF24' : '#FB7185';
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [show]);

  if (!show) return null;

  return (
    <div
      ref={textRef}
      aria-hidden="true"
      className="pointer-events-none fixed bottom-2 left-2 z-50 rounded-lg border border-white/10 bg-[#0E121B]/95 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400"
    >
      -- FPS · max --ms · drop 0
    </div>
  );
});
