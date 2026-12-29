import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import ResponsiveModal from './ResponsiveModal';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      title={title}
      onClose={busy ? () => {} : onCancel}
      maxWidthClass="md:max-w-sm"
      zIndexClass="z-[60]"
    >
      <div className="space-y-4">
        <div className="neu-inset-sm flex items-start gap-3 rounded-2xl p-3.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="neu-btn min-h-[44px] rounded-2xl px-4 text-sm font-semibold text-slate-700 disabled:opacity-50 dark:text-slate-200"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="neu-btn min-h-[44px] rounded-2xl border border-rose-500/35 px-4 text-sm font-semibold text-rose-600 disabled:opacity-50 dark:text-rose-400"
          >
            {busy ? 'Eliminando...' : confirmLabel}
          </button>
        </div>
      </div>
    </ResponsiveModal>
  );
}
