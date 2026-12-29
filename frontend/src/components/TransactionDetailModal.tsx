import { useEffect, useState } from 'react';
import { Trash2, Wallet, X } from 'lucide-react';
import { API_URL, getStoredToken } from '../lib/api';
import { formatMoney } from '../lib/currency';
import type { Transaction } from '../types';
import MobileSheet from './MobileSheet';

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
  const [deleting, setDeleting] = useState(false);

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

  if (!transaction) return null;

  const accountLabel = transaction.account
    ? `${transaction.type === 'INCOME' ? 'En' : 'De'} ${transaction.account.name}`
    : 'Sin cuenta enlazada';

  const handleDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(transaction.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const body = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="neu-card-sm inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold text-slate-700 dark:text-slate-200">
          <Wallet className="h-3.5 w-3.5 text-slate-500" />
          {accountLabel}
        </span>
        {transaction.category && (
          <span className="neu-inset-sm rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
            {transaction.category.name}
          </span>
        )}
        {transaction.contact && (
          <span className="neu-inset-sm rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
            {transaction.contact.name}
          </span>
        )}
      </div>

      <div className="neu-inset tabular-nums grid grid-cols-2 gap-3 rounded-2xl p-3.5 text-xs">
        <div>
          <p className="text-slate-500">Anclado USD</p>
          <p
            className={`text-base font-bold ${
              transaction.type === 'INCOME'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {transaction.type === 'INCOME' ? '+' : '-'}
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
          Original: {formatMoney(transaction.originalAmount, transaction.originalCurrency)} · Tasa{' '}
          {transaction.exchangeRateUsed.toFixed(4)} ({transaction.rateSource})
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
                  <p className="font-medium text-slate-800 dark:text-slate-100">{item.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.quantity} × {item.unitPrice.toFixed(2)}
                  </p>
                </div>
                <span className="tabular-nums font-semibold">{item.totalPrice.toFixed(2)}</span>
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

      {onDelete && (
        <button
          type="button"
          disabled={deleting}
          onClick={() => void handleDelete()}
          className="neu-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-rose-600 disabled:opacity-60 dark:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
          {deleting ? 'Eliminando...' : 'Eliminar movimiento'}
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Bottom Sheet */}
      <MobileSheet
        open={Boolean(transaction)}
        title={transaction.description || (transaction.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
        subtitle={`${transaction.transactionDate.slice(0, 10)}${
          transaction.contact ? ` · ${transaction.contact.name}` : ''
        }`}
        onClose={onClose}
      >
        {body}
      </MobileSheet>

      {/* Desktop Centered Modal */}
      <div
        className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] md:flex"
        onClick={onClose}
      >
        <div
          className="neu-card neu-modal-enter max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-2 border-b neu-divider pb-3">
            <div>
              <p className="text-xs text-slate-500">{transaction.transactionDate.slice(0, 10)}</p>
              <h2 className="text-base font-bold text-slate-800 dark:text-white">
                {transaction.description || (transaction.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="neu-btn rounded-full p-1.5 text-slate-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {body}
        </div>
      </div>
    </>
  );
}
