import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';

interface ResponsiveModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  onClose: () => void;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: ReactNode;
}

const EXIT_MS = 200;

export default function ResponsiveModal({
  open,
  title,
  subtitle,
  footer,
  onClose,
  maxWidthClass = 'md:max-w-lg',
  zIndexClass = 'z-50',
  children,
}: ResponsiveModalProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useBodyScrollLock(rendered);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const timer = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, EXIT_MS);
      return () => window.clearTimeout(timer);
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!rendered) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex h-[100dvh] touch-none items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4 ${
        closing ? 'neu-backdrop-exit pointer-events-none' : 'neu-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`neu-card flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl md:max-h-[88vh] md:rounded-3xl ${maxWidthClass} ${
          closing ? 'neu-sheet-exit md:neu-modal-exit' : 'neu-sheet-enter md:neu-modal-enter'
        }`}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b neu-divider px-5 pt-5 pb-3.5 md:px-6 md:pt-6">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-800 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="neu-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body (only scrollable area) */}
        <div
          className={`min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 py-4 md:px-6 ${
            !footer ? 'safe-bottom md:pb-6' : ''
          }`}
        >
          {children}
        </div>

        {/* Fixed Footer */}
        {footer && (
          <div className="safe-bottom shrink-0 border-t neu-divider px-5 pt-3 pb-4 md:px-6 md:pb-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
