import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface MobileSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

const EXIT_MS = 200;

export default function MobileSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
}: MobileSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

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

  if (!rendered) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex h-[100dvh] items-end bg-black/45 backdrop-blur-[2px] md:hidden ${
        closing ? 'neu-backdrop-exit pointer-events-none' : 'neu-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`neu-card safe-bottom max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl p-5 ${
          closing ? 'neu-sheet-exit' : 'neu-sheet-enter'
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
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

        {children}
      </div>
    </div>
  );
}
