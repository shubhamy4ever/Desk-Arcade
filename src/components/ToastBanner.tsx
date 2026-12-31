import React from 'react';
import type { ToastItem } from '../network/useDeskArcade';

export const ToastBanner: React.FC<{ toasts: ToastItem[] }> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed top-3 inset-x-0 z-50 flex flex-col items-center gap-2 px-3">
      {toasts.map((t) => {
        const cls =
          t.tone === 'error'
            ? 'bg-[#3C2029] border-[#E85D75]/60 text-[#FFD9DF]'
            : t.tone === 'success'
              ? 'bg-[#1E352B] border-[#34C77B]/60 text-[#D4F8E5]'
              : 'bg-[#2E3144] border-white/[0.14] text-[#F5F6FA]';
        return (
          <div
            key={t.id}
            className={`max-w-sm w-full rounded-2xl border px-3.5 py-2.5 text-xs font-semibold text-center shadow-xl animate-toast-in ${cls}`}
          >
            {t.message}
          </div>
        );
      })}
    </div>
  );
};
