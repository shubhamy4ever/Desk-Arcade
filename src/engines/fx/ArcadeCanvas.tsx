import React, { useEffect, useRef } from 'react';
import { clamp } from './math';

export interface ArcadeCanvasFrame {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  dt: number;
  elapsed: number;
}

interface ArcadeCanvasProps {
  /** Logical coordinate width (optional). When omitted, uses CSS pixel width. */
  logicalWidth?: number;
  /** Logical coordinate height (optional). When omitted, uses CSS pixel height. */
  logicalHeight?: number;
  /** Render callback invoked at display refresh rate with clamped dt <= 0.05s. */
  onFrame?: (frame: ArcadeCanvasFrame) => void;
  /** One-shot callback when canvas resizes or mounts (useful for static renders). */
  onReady?: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => void;
  className?: string;
  style?: React.CSSProperties;
  onPointerDown?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerMove?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerUp?: React.PointerEventHandler<HTMLCanvasElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLCanvasElement>;
  onClick?: React.MouseEventHandler<HTMLCanvasElement>;
  'aria-label'?: string;
}

/**
 * Reusable HiDPI Canvas 2D component that scales backing buffer by
 * devicePixelRatio (clamped 1–2.5x) via ResizeObserver for razor-sharp visuals
 * on mobile Retina screens and desktop monitors without frame drops.
 */
export const ArcadeCanvas: React.FC<ArcadeCanvasProps> = ({
  logicalWidth,
  logicalHeight,
  onFrame,
  onReady,
  className = '',
  style,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onClick,
  'aria-label': ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 300, height: 200, dpr: 1 });
  const onFrameRef = useRef(onFrame);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(rect.width));
      const cssH = Math.max(1, Math.round(rect.height));
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      sizeRef.current = { width: cssW, height: cssH, dpr };
      onReadyRef.current?.(canvas, ctx);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      const cb = onFrameRef.current;
      if (cb) {
        const { width, height, dpr } = sizeRef.current;
        ctx.save();
        if (logicalWidth && logicalHeight) {
          ctx.setTransform(
            (width * dpr) / logicalWidth,
            0,
            0,
            (height * dpr) / logicalHeight,
            0,
            0
          );
          cb({ ctx, width: logicalWidth, height: logicalHeight, dpr, dt, elapsed });
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          cb({ ctx, width, height, dpr, dt, elapsed });
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(loop);
    };

    if (onFrameRef.current) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [logicalWidth, logicalHeight]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      style={style}
    >
      <canvas
        ref={canvasRef}
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={onClick}
        className="block w-full h-full touch-none select-none"
      />
    </div>
  );
};

