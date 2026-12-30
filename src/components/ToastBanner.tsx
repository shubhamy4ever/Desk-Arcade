import React from 'react';
import type { ToastItem } from '../network/useDeskArcade';

export const ToastBanner: React.FC<{ toasts: ToastItem[] }> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed top-3 inset-x-0 z-50 flex flex-col items-center gap-2 px-3">
      {toasts.map((t) => {
        const cls =
          t.tone === 'error'
            ? 'bg-rose-950/90 border-rose-500/60 text-rose-100'
            : t.tone === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-100'
              : 'bg-slate-900/95 border-slate-600/60 text-slate-100';
        return (
          <div
            key={t.id}
            className={`max-w-sm w-full rounded-xl border px-3.5 py-2 text-xs font-semibold text-center shadow-2xl backdrop-blur-md ${cls}`}
          >
            {t.message}
          </div>
        );
      })}
    </div>
  );
};

