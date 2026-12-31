import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalShellProps {
  open: boolean;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Shared portal-mounted Modal / Bottom Sheet shell.
 * Always renders into document.body so no parent transform, overflow, or
 * content-visibility container can ever clip or offset position: fixed.
 *
 * Mobile (<640px): slide-up bottom sheet (max-h-[85dvh]).
 * Desktop (>=640px): centered elevated warm tabletop card (max-h-[85dvh]).
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  title,
  subtitle,
  icon,
  footer,
  maxWidthClass = 'sm:max-w-md',
  onClose,
  children,
  ariaLabel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? (typeof title === 'string' ? title : 'Dialog')}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[85dvh] rounded-t-3xl sm:rounded-3xl bg-[#242636] border border-white/[0.1] shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] animate-sheet-up`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <div className="text-base font-bold text-[#F5F6FA] leading-snug truncate">
                {title}
              </div>
              {subtitle && (
                <div className="text-xs text-[#A3A7C0] truncate">{subtitle}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-10 w-10 rounded-xl bg-[#2E3144] border border-white/[0.08] hover:bg-[#383C52] text-[#D7DAE8] hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>

        {/* Pinned Footer */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#202231] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

