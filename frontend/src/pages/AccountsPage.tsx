import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import MobileSheet from '../components/MobileSheet';
import QuickTransferForm from '../components/QuickTransferForm';
import ResponsiveModal from '../components/ResponsiveModal';
import TransactionDetailModal from '../components/TransactionDetailModal';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import { formatNumberForInput, parseDecimal, sanitizeDecimalInput } from '../lib/number';
import {
  invalidateAfterAccountChange,
  invalidateAfterCategoryChange,
  invalidateAfterTransactionChange,
  useAccountsQuery,
  useLatestRatesQuery,
} from '../lib/queries';
import { findBankByCode, VENEZUELAN_BANKS } from '../lib/venezuelanBanks';
import type { Account, AccountType, Currency, Transaction, TransactionsResponse } from '../types';

const typeLabels: Record<AccountType, string> = {
  CASH: 'Efectivo',
  BANK: 'Banco / Pago Móvil',
  WALLET: 'Billetera Digital',
  CARD: 'Tarjeta',
};

export default function AccountsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: accounts = [] } = useAccountsQuery();
  const { data: rates = null } = useLatestRatesQuery();
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [currency, setCurrency] = useState<Currency>('VES');
  const [initialBalance, setInitialBalance] = useState('0');
  const [bankCode, setBankCode] = useState('');
  const [accountLast4, setAccountLast4] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accountTxs, setAccountTxs] = useState<Transaction[]>([]);
  const [accountSummary, setAccountSummary] = useState<TransactionsResponse['summary'] | null>(null);
  const [loadingAccountDetail, setLoadingAccountDetail] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);

  // Edit account modal state
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('BANK');
  const [editCurrency, setEditCurrency] = useState<Currency>('VES');
  const [editInitialBalance, setEditInitialBalance] = useState('0');
  const [editBankCode, setEditBankCode] = useState('');
  const [editAccountLast4, setEditAccountLast4] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const openAccountDetail = async (acc: Account) => {
    setSelectedAccount(acc);
    setLoadingAccountDetail(true);
    try {
      const res = await apiRequest<TransactionsResponse>(
        `/transactions?accountId=${encodeURIComponent(acc.id)}&limit=100`,
      );
      setAccountTxs(res.data);
      setAccountSummary(res.summary);
    } finally {
      setLoadingAccountDetail(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const selectedBank = findBankByCode(bankCode);
      await apiRequest('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          currency,
          initialBalance: parseDecimal(initialBalance) || 0,
          bankCode: bankCode || undefined,
          bankName: selectedBank?.name || undefined,
          accountLast4: accountLast4.replace(/\D/g, '').slice(-4) || undefined,
        }),
      });
      setName('');
      setInitialBalance('0');
      setBankCode('');
      setAccountLast4('');
      setMobileCreateOpen(false);
      await invalidateAfterAccountChange(queryClient);
      toast.success('Cuenta creada correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setEditName(acc.name);
    setEditType(acc.type);
    setEditCurrency(acc.currency);
    setEditInitialBalance(formatNumberForInput(acc.initialBalance));
    setEditBankCode(acc.bankCode ?? '');
    setEditAccountLast4(acc.accountLast4 ?? '');
    setEditError(null);
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const selectedBank = findBankByCode(editBankCode);
      const updated = await apiRequest<Account>(`/accounts/${editingAccount.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          type: editType,
          currency: editCurrency,
          initialBalance: parseDecimal(editInitialBalance) || 0,
          bankCode: editType === 'BANK' || editType === 'CARD' ? editBankCode || '' : '',
          bankName:
            editType === 'BANK' || editType === 'CARD' ? selectedBank?.name || '' : '',
          accountLast4:
            editType === 'BANK' || editType === 'CARD'
              ? editAccountLast4.replace(/\D/g, '').slice(-4)
              : '',
        }),
      });
      setEditingAccount(null);
      if (selectedAccount?.id === updated.id) {
        setSelectedAccount(updated);
      }
      await invalidateAfterAccountChange(queryClient);
      toast.success('Cuenta actualizada correctamente.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'No se pudo actualizar la cuenta.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAccount) return;
    const res = await apiRequest<{ deleted: boolean; deletedTransactionsCount?: number }>(
      `/accounts/${deletingAccount.id}`,
      { method: 'DELETE' },
    );
    if (selectedAccount?.id === deletingAccount.id) setSelectedAccount(null);
    setDeletingAccount(null);
    await invalidateAfterAccountChange(queryClient);
    const removedTxs = res.deletedTransactionsCount ?? 0;
    toast.success(
      removedTxs > 0
        ? `Cuenta eliminada junto con ${removedTxs} movimiento(s) asociado(s).`
        : 'Cuenta eliminada correctamente.',
    );
  };

  const handleDeleteTx = async (id: string) => {
    await apiRequest(`/transactions/${id}`, { method: 'DELETE' });
    setSelectedTx(null);
    await invalidateAfterTransactionChange(queryClient);
    toast.success('Movimiento eliminado correctamente.');
    if (selectedAccount) {
      await openAccountDetail(selectedAccount);
    }
  };

  const accountDetailContent = selectedAccount && (
    <div className="space-y-4">
      <div className="neu-inset tabular-nums grid grid-cols-3 gap-2 rounded-2xl p-3.5 text-xs">
        <div>
          <p className="text-[10px] text-slate-500">Saldo inicial</p>
          <p className="font-bold text-slate-900 dark:text-white">
            {formatMoney(selectedAccount.initialBalance, selectedAccount.currency)}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-slate-500">Ingresos</p>
          <p className="font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(accountSummary?.totalIncomeUsd ?? 0, 'USD')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-slate-500">Gastos</p>
          <p className="font-bold text-rose-600 dark:text-rose-400">
            {formatMoney(accountSummary?.totalExpenseUsd ?? 0, 'USD')}
          </p>
        </div>
      </div>

      <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
        {loadingAccountDetail ? (
          <p className="py-6 text-center text-xs text-slate-500">Cargando movimientos...</p>
        ) : accountTxs.length === 0 ? (
          <p className="neu-inset-sm rounded-2xl py-8 text-center text-xs text-slate-500">
            Aún no hay movimientos asociados a esta cuenta.
          </p>
        ) : (
          accountTxs.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => setSelectedTx(tx)}
              className="neu-card-sm flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:-translate-y-0.5 active:scale-[0.99]"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                  {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {tx.transactionDate.slice(0, 10)}
                  {tx.category ? ` · ${tx.category.name}` : ''}
                  {tx.contact ? ` · ${tx.contact.name}` : ''}
                </p>
              </div>
              <div className="tabular-nums shrink-0 text-right">
                <p
                  className={`font-bold ${
                    tx.type === 'INCOME'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '-'}
                  {formatMoney(tx.amountUsd, 'USD')}
                </p>
                <p className="text-[10px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="hidden items-center justify-between gap-4 md:flex">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Cuentas y Billeteras</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Registra dónde guardas y mueves tu dinero (Efectivo USD, Pago Móvil Bs., Binance, Tarjetas).
          </p>
        </div>
        {accounts.length >= 2 && (
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="neu-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transferir entre cuentas
          </button>
        )}
      </div>

      {/* Mobile Action Header */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {accounts.length} cuentas activas
        </p>
        <div className="flex items-center gap-2">
          {accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="neu-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Transferir
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileCreateOpen(true)}
            className="neu-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Nueva
          </button>
        </div>
      </div>

      {/* Desktop Form */}
      <form
        onSubmit={handleCreate}
        className="neu-card hidden gap-3 rounded-3xl p-5 md:grid lg:grid-cols-6"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre (ej. Mercantil Bs.)"
          className="neu-input h-10 rounded-xl px-3 text-sm lg:col-span-2"
        />

        <select
          value={type}
          onChange={(e) => setType(e.target.value as AccountType)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="CASH">Efectivo</option>
          <option value="BANK">Banco</option>
          <option value="WALLET">Billetera</option>
          <option value="CARD">Tarjeta</option>
        </select>

        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="USD">USD ($)</option>
          <option value="VES">VES (Bs.)</option>
          <option value="USDT">USDT</option>
          <option value="EUR">EUR (€)</option>
        </select>

        <input
          type="text"
          inputMode="decimal"
          value={initialBalance}
          onChange={(e) => setInitialBalance(sanitizeDecimalInput(e.target.value))}
          placeholder="Saldo inicial (ej. 100,50)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

        <button
          type="submit"
          disabled={saving}
          className="neu-btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Crear
        </button>

        {(type === 'BANK' || type === 'CARD') && (
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-6">
            <select
              value={bankCode}
              onChange={(e) => {
                const code = e.target.value;
                setBankCode(code);
                const found = findBankByCode(code);
                if (found && !name.trim()) {
                  setName(`${found.shortName} ${currency === 'VES' ? 'Bs.' : currency}`);
                }
              }}
              className="neu-input h-10 rounded-xl px-3 text-sm sm:col-span-2"
            >
              <option value="">Banco en Venezuela (opcional)</option>
              {VENEZUELAN_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={accountLast4}
              onChange={(e) => setAccountLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Últimos 4 dígitos (ej. 9385)"
              className="neu-input h-10 rounded-xl px-3 text-sm"
            />
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 lg:col-span-6">{error}</p>
        )}
      </form>

      {/* Mobile Bottom Sheet Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title="Nueva cuenta"
        subtitle="Efectivo, banco, billetera digital o tarjeta"
        onClose={() => setMobileCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej. Mercantil Bs.)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="CASH">Efectivo</option>
              <option value="BANK">Banco</option>
              <option value="WALLET">Billetera</option>
              <option value="CARD">Tarjeta</option>
            </select>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="USD">USD ($)</option>
              <option value="VES">VES (Bs.)</option>
              <option value="USDT">USDT</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>

          {(type === 'BANK' || type === 'CARD') && (
            <div className="space-y-2.5">
              <select
                value={bankCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setBankCode(code);
                  const found = findBankByCode(code);
                  if (found && !name.trim()) {
                    setName(`${found.shortName} ${currency === 'VES' ? 'Bs.' : currency}`);
                  }
                }}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                <option value="">Banco en Venezuela (opcional)</option>
                {VENEZUELAN_BANKS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={accountLast4}
                onChange={(e) => setAccountLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Últimos 4 dígitos de cuenta (opcional, ej. 9385)"
                className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
              />
            </div>
          )}

          <input
            type="text"
            inputMode="decimal"
            value={initialBalance}
            onChange={(e) => setInitialBalance(sanitizeDecimalInput(e.target.value))}
            placeholder="Saldo inicial (ej. 100,50)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Creando...' : 'Crear cuenta'}
          </button>
        </form>
      </MobileSheet>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            onClick={() => void openAccountDetail(acc)}
            className="neu-card flex cursor-pointer flex-col justify-between rounded-3xl p-5 transition hover:-translate-y-0.5 active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="neu-inset-sm inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {typeLabels[acc.type]}
                </span>
                <h2 className="mt-2.5 flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-white">
                  {acc.name}
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </h2>
                {(acc.bankName || acc.accountLast4) && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {acc.bankName ? `${acc.bankName}` : ''}
                    {acc.bankName && acc.accountLast4 ? ' · ' : ''}
                    {acc.accountLast4 ? `****${acc.accountLast4}` : ''}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditModal(acc);
                  }}
                  title="Editar cuenta"
                  className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeletingAccount(acc);
                  }}
                  title="Eliminar cuenta"
                  className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-1 border-t neu-divider pt-3">
              {(acc.currentBalance ?? acc.initialBalance) > 0 ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-slate-500">Saldo actual</span>
                    <span className="tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(acc.currentBalance ?? acc.initialBalance, acc.currency)}
                    </span>
                  </div>
                  {acc.initialBalance > 0 && acc.currentBalance !== acc.initialBalance && (
                    <div className="flex items-baseline justify-between text-[11px] text-slate-400">
                      <span>Saldo inicial</span>
                      <span className="tabular-nums">
                        {formatMoney(acc.initialBalance, acc.currency)}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">Saldo inicial</span>
                  <span className="tabular-nums text-base font-bold text-slate-900 dark:text-white">
                    {formatMoney(acc.initialBalance, acc.currency)}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Account Detail Modal (Animated Mobile Sheet + Desktop Modal) */}
      <ResponsiveModal
        open={Boolean(selectedAccount)}
        title={selectedAccount?.name || 'Detalle de cuenta'}
        subtitle={
          selectedAccount
            ? `${typeLabels[selectedAccount.type]} · ${accountTxs.length} movimientos`
            : undefined
        }
        onClose={() => setSelectedAccount(null)}
      >
        {selectedAccount && (
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => openEditModal(selectedAccount)}
              className="neu-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar cuenta
            </button>
          </div>
        )}
        {accountDetailContent}
      </ResponsiveModal>

      {/* Edit Account Modal */}
      <ResponsiveModal
        open={Boolean(editingAccount)}
        title="Editar cuenta"
        subtitle={editingAccount?.name}
        onClose={() => setEditingAccount(null)}
        maxWidthClass="md:max-w-md"
      >
        <form onSubmit={handleUpdate} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-slate-500">Nombre de la cuenta</label>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Tipo</label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as AccountType)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                <option value="CASH">Efectivo</option>
                <option value="BANK">Banco</option>
                <option value="WALLET">Billetera</option>
                <option value="CARD">Tarjeta</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Moneda</label>
              <select
                value={editCurrency}
                onChange={(e) => setEditCurrency(e.target.value as Currency)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                <option value="USD">USD ($)</option>
                <option value="VES">VES (Bs.)</option>
                <option value="USDT">USDT</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          {(editType === 'BANK' || editType === 'CARD') && (
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Banco en Venezuela</label>
                <select
                  value={editBankCode}
                  onChange={(e) => setEditBankCode(e.target.value)}
                  className="neu-input h-11 w-full rounded-xl px-3 text-sm"
                >
                  <option value="">Sin especificar</option>
                  {VENEZUELAN_BANKS.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">
                  Últimos 4 dígitos (para auto-detectar Pago Móvil)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={editAccountLast4}
                  onChange={(e) =>
                    setEditAccountLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="Ej. 9385"
                  className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-slate-500">Saldo inicial</label>
            <input
              type="text"
              inputMode="decimal"
              value={editInitialBalance}
              onChange={(e) => setEditInitialBalance(sanitizeDecimalInput(e.target.value))}
              className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
            />
          </div>

          {editError && <p className="text-xs text-rose-600 dark:text-rose-400">{editError}</p>}

          <button
            type="submit"
            disabled={savingEdit}
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            {savingEdit ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      </ResponsiveModal>

      {/* Transfer Between Own Accounts Modal */}
      <ResponsiveModal
        open={transferOpen}
        title="Transferir entre cuentas"
        subtitle="Misma moneda o intercambio de divisas con comisión opcional"
        onClose={() => setTransferOpen(false)}
      >
        <QuickTransferForm
          accounts={accounts}
          rates={rates}
          onSuccess={async ({ feeAmount }) => {
            setTransferOpen(false);
            await invalidateAfterAccountChange(queryClient);
            if (feeAmount > 0) {
              await invalidateAfterCategoryChange(queryClient);
            }
            toast.success(
              feeAmount > 0
                ? 'Transferencia y comisión registradas con éxito.'
                : 'Transferencia registrada con éxito.',
            );
          }}
        />
      </ResponsiveModal>

      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onDelete={handleDeleteTx}
      />

      <ConfirmModal
        open={Boolean(deletingAccount)}
        title="¿Eliminar cuenta?"
        message={`¡Atención! Al eliminar la cuenta "${deletingAccount?.name ?? ''}", también se eliminarán permanentemente todos los movimientos asociados a ella. Esta acción no se puede deshacer.`}
        confirmLabel="Sí, eliminar todo"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingAccount(null)}
      />
    </div>
  );
}
