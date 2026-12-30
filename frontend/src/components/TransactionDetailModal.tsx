import { useEffect, useState } from 'react';
import { Trash2, Wallet } from 'lucide-react';
import { API_URL, getStoredToken } from '../lib/api';
import { formatMoney } from '../lib/currency';
import type { Transaction } from '../types';
import ConfirmModal from './ConfirmModal';
import ResponsiveModal from './ResponsiveModal';

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void> | void;
}

export default function TransactionDetailModal({
  transaction,
  onClose,
  onDelete,
}: TransactionDetailModalProps) {
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!transaction?.receiptId) {
      setReceiptBlobUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    const token = getStoredToken();
    fetch(`${API_URL}/receipts/${transaction.receiptId}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setReceiptBlobUrl(objectUrl);
        }
      })
      .catch(() => {});

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [transaction]);

  const accountLabel =
    transaction?.type === 'TRANSFER' && transaction.account && transaction.destinationAccount
      ? `${transaction.account.name} → ${transaction.destinationAccount.name}`
      : transaction?.account
        ? `${transaction.type === 'INCOME' ? 'En' : 'De'} ${transaction.account.name}`
        : 'Sin cuenta enlazada';

  const handleConfirmDelete = async () => {
    if (!transaction || !onDelete) return;
    await onDelete(transaction.id);
    setConfirmOpen(false);
    onClose();
  };

  return (
    <>
      <ResponsiveModal
        open={Boolean(transaction)}
        title={
          transaction
            ? transaction.description || (transaction.type === 'INCOME' ? 'Ingreso' : 'Gasto')
            : 'Detalle de movimiento'
        }
        subtitle={
          transaction
            ? `${transaction.transactionDate.slice(0, 10)}${
                transaction.contact ? ` · ${transaction.contact.name}` : ''
              }`
            : undefined
        }
        onClose={onClose}
        maxWidthClass="md:max-w-md"
        footer={
          transaction && onDelete ? (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="neu-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-rose-600 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
              Eliminar movimiento
            </button>
          ) : undefined
        }
      >
        {transaction && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="neu-card-sm inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold text-slate-700 dark:text-slate-200">
                <Wallet className="h-3.5 w-3.5 text-slate-500" />
                {accountLabel}
              </span>
              {(transaction.categories && transaction.categories.length > 0
                ? transaction.categories
                : transaction.category
                  ? [transaction.category]
                  : []
              ).map((cat) => (
                <span
                  key={cat.id}
                  className="neu-inset-sm rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300"
                >
                  {cat.name}
                </span>
              ))}
              {transaction.contact && (
                <span className="neu-inset-sm rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                  {transaction.contact.name}
                </span>
              )}
              {transaction.reference && (
                <span className="neu-inset-sm tabular-nums rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                  Ref. {transaction.reference}
                </span>
              )}
            </div>

            <div className="neu-inset tabular-nums grid grid-cols-2 gap-3 rounded-2xl p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Anclado USD</p>
                <p
                  className={`text-base font-bold ${
                    transaction.type === 'TRANSFER'
                      ? 'text-sky-600 dark:text-sky-400'
                      : transaction.type === 'INCOME'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {transaction.type === 'TRANSFER'
                    ? '⇄ '
                    : transaction.type === 'INCOME'
                      ? '+'
                      : '-'}
                  {formatMoney(transaction.amountUsd, 'USD')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Anclado Bs.</p>
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {formatMoney(transaction.amountVes, 'VES')}
                </p>
              </div>
              <div className="col-span-2 text-[11px] text-slate-500">
                Original: {formatMoney(transaction.originalAmount, transaction.originalCurrency)}
                {transaction.type === 'TRANSFER' &&
                transaction.destinationAmount &&
                transaction.destinationCurrency &&
                transaction.destinationCurrency !== transaction.originalCurrency
                  ? ` → Recibido: ${formatMoney(transaction.destinationAmount, transaction.destinationCurrency)}`
                  : ''}{' '}
                · Tasa {transaction.exchangeRateUsed.toFixed(4)} ({transaction.rateSource})
              </div>
            </div>

            {transaction.items && transaction.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Desglose de productos ({transaction.items.length})
                </p>
                <div className="space-y-1.5">
                  {transaction.items.map((item) => (
                    <div
                      key={item.id}
                      className="neu-card-sm flex items-center justify-between rounded-xl px-3.5 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.quantity} × {item.unitPrice.toFixed(2)}
                        </p>
                      </div>
                      <span className="tabular-nums font-semibold">
                        {item.totalPrice.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {receiptBlobUrl && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recibo adjunto
                </p>
                <div className="neu-inset overflow-hidden rounded-2xl p-2">
                  <img
                    src={receiptBlobUrl}
                    alt="Recibo adjunto"
                    className="max-h-64 w-full rounded-xl object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </ResponsiveModal>

      <ConfirmModal
        open={confirmOpen}
        title="¿Eliminar movimiento?"
        message="Esta acción eliminará el movimiento del historial y actualizará tu balance neto. No se puede deshacer."
        confirmLabel="Sí, eliminar"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
