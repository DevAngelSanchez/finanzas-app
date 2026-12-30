import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ArrowRight, Camera, Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import QuickTransactionForm from '../components/QuickTransactionForm';
import QuickTransferForm from '../components/QuickTransferForm';
import ResponsiveModal from '../components/ResponsiveModal';
import TransactionDetailModal from '../components/TransactionDetailModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import { formatInstallmentStatus } from '../lib/debtStatus';
import {
  invalidateAfterAccountChange,
  invalidateAfterCategoryChange,
  invalidateAfterRateChange,
  invalidateAfterTransactionChange,
  useAccountsQuery,
  useAnalyticsQuery,
  useCategoriesQuery,
  useContactsQuery,
  useDebtScheduleQuery,
  useLatestRatesQuery,
  useTransactionsQuery,
} from '../lib/queries';
import type { Transaction } from '../types';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: accounts = [] } = useAccountsQuery();
  const { data: categories = [] } = useCategoriesQuery();
  const { data: contacts = [] } = useContactsQuery();
  const { data: txData = null } = useTransactionsQuery('limit=5');
  const { data: analytics = null } = useAnalyticsQuery(6);
  const { data: scheduleRaw = [] } = useDebtScheduleQuery();
  const { data: rates = null } = useLatestRatesQuery();

  const [syncing, setSyncing] = useState(false);
  const [newTxOpen, setNewTxOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'tx' | 'transfer'>('tx');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const schedule = scheduleRaw.slice(0, 5);

  const handleSyncBcv = async () => {
    setSyncing(true);
    try {
      await apiRequest('/exchange-rates/sync', { method: 'POST' });
      await invalidateAfterRateChange(queryClient);
      toast.success('Tasas BCV sincronizadas correctamente.');
    } catch {
      toast.error('No se pudieron sincronizar las tasas BCV.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    await apiRequest(`/transactions/${id}`, { method: 'DELETE' });
    setSelectedTx(null);
    await invalidateAfterTransactionChange(queryClient);
    toast.success('Movimiento eliminado correctamente.');
  };

  const summary = txData?.summary;
  const firstName = user?.name?.trim().split(/\s+/)[0] || '';
  const greeting = getTimeGreeting();
  const usdDeltaPercent = summary?.netUsdChangePercent ?? 0;
  const usdDeltaAmount = summary?.netUsdChange ?? 0;
  const bcvDeltaPercent = rates?.bcvUsdChangePercent ?? summary?.bcvChangePercent ?? 0;
  const maxMonthlyVal = Math.max(
    ...(analytics?.monthlySeries.flatMap((m) => [m.incomeUsd, m.expenseUsd]) ?? [0]),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Mobile Greeting + Hero Balance Card */}
      <section className="space-y-4 md:hidden">
        <div className="px-1">
          <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-white">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Resumen consolidado de tus finanzas
          </p>
        </div>

        <div className="neu-card rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Balance Neto
            </p>
            <button
              onClick={handleSyncBcv}
              disabled={syncing}
              className="neu-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
              BCV
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <p className="tabular-nums text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formatMoney(summary?.netUsd ?? 0, 'USD')}
            </p>
            {(summary?.netUsd ?? 0) !== 0 && (
              <span
                className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  usdDeltaPercent > 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : usdDeltaPercent < 0
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'neu-inset-sm text-slate-500 dark:text-slate-400'
                }`}
              >
                {usdDeltaPercent > 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : usdDeltaPercent < 0 ? (
                  <TrendingDown className="h-3 w-3" />
                ) : null}
                {usdDeltaPercent > 0 ? '+' : ''}
                {usdDeltaPercent.toFixed(2)}%
                {usdDeltaAmount !== 0 && (
                  <span className="font-medium opacity-80">
                    ({usdDeltaAmount > 0 ? '+' : ''}
                    {formatMoney(usdDeltaAmount, 'USD')})
                  </span>
                )}
              </span>
            )}
          </div>
          <p className="tabular-nums mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="neu-inset-sm rounded-2xl p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Ingresos</p>
              <p className="tabular-nums mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-400">
                {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
              </p>
            </div>
            <div className="neu-inset-sm rounded-2xl p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Gastos</p>
              <p className="tabular-nums mt-0.5 text-base font-bold text-rose-600 dark:text-rose-400">
                {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/scan"
            className="neu-btn-primary flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"
          >
            <Camera className="h-4 w-4" />
            Escanear Recibo
          </Link>
          <button
            type="button"
            onClick={() => setNewTxOpen(true)}
            className="neu-btn flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-slate-800 dark:text-slate-100"
          >
            <Plus className="h-4 w-4" />
            Movimiento
          </button>
        </div>
      </section>

      {/* Desktop Header */}
      <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 dark:text-white">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Balance consolidado en USD con anclaje histórico a tasas BCV.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleSyncBcv}
            disabled={syncing}
            className="neu-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-60 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar BCV'}
          </button>
          <Link
            to="/scan"
            className="neu-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
          >
            Escanear recibo (IA)
          </Link>
          <button
            type="button"
            onClick={() => setNewTxOpen(true)}
            className="neu-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
            Registrar movimiento
          </button>
        </div>
      </div>

      {/* Desktop KPI Strip */}
      <section className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-4">
        <div className="neu-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Balance Neto</p>
            {(summary?.netUsd ?? 0) !== 0 && (
              <span
                title="Variación del poder adquisitivo en USD según la tasa BCV vigente"
                className={`tabular-nums inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  usdDeltaPercent > 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : usdDeltaPercent < 0
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'neu-inset-sm text-slate-500 dark:text-slate-400'
                }`}
              >
                {usdDeltaPercent > 0 ? (
                  <TrendingUp className="h-2.5 w-2.5" />
                ) : usdDeltaPercent < 0 ? (
                  <TrendingDown className="h-2.5 w-2.5" />
                ) : null}
                {usdDeltaPercent > 0 ? '+' : ''}
                {usdDeltaPercent.toFixed(2)}%
              </span>
            )}
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {formatMoney(summary?.netUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="neu-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ingresos Totales</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-slate-500">
            {formatMoney(summary?.totalIncomeVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="neu-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Gastos Totales</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-slate-500">
            {formatMoney(summary?.totalExpenseVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="neu-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">BCV Dólar Hoy</p>
            {bcvDeltaPercent !== 0 && (
              <span
                className={`tabular-nums inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  bcvDeltaPercent > 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                }`}
              >
                {bcvDeltaPercent > 0 ? '+' : ''}
                {bcvDeltaPercent.toFixed(2)}%
              </span>
            )}
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {accounts.length} cuentas activas · {txData?.total ?? 0} movimientos
          </p>
        </div>
      </section>

      {/* Recent Activity & Upcoming Payments */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="neu-card min-w-0 rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 dark:text-white">
              Últimos movimientos
            </h2>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Ver todos
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {!txData || txData.data.length === 0 ? (
              <p className="neu-inset-sm rounded-2xl py-8 text-center text-xs text-slate-500">
                Aún no tienes movimientos registrados.
              </p>
            ) : (
              txData.data.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="neu-card-sm flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm transition hover:-translate-y-0.5 active:scale-[0.99]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {tx.description ||
                        (tx.type === 'TRANSFER'
                          ? 'Transferencia'
                          : tx.type === 'INCOME'
                            ? 'Ingreso'
                            : 'Gasto')}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {tx.transactionDate.slice(0, 10)}
                      {tx.type === 'TRANSFER' && tx.account && tx.destinationAccount
                        ? ` · ${tx.account.name} → ${tx.destinationAccount.name}`
                        : tx.account
                          ? ` · ${tx.type === 'INCOME' ? 'En' : 'De'} ${tx.account.name}`
                          : ''}
                      {tx.contact ? ` · ${tx.contact.name}` : ''}
                    </p>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <p
                      className={`font-bold ${
                        tx.type === 'TRANSFER'
                          ? 'text-sky-600 dark:text-sky-400'
                          : tx.type === 'INCOME'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'TRANSFER' ? '⇄ ' : tx.type === 'INCOME' ? '+' : '-'}
                      {formatMoney(tx.amountUsd, 'USD')}
                    </p>
                    <p className="text-[11px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="neu-card min-w-0 rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 dark:text-white">
              Próximos pagos y cobros
            </h2>
            <Link
              to="/debts"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Ver agenda
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {schedule.length === 0 ? (
              <p className="neu-inset-sm rounded-2xl py-8 text-center text-xs text-slate-500">
                No tienes pagos ni cobros pendientes próximos.
              </p>
            ) : (
              schedule.map((item) => (
                <div
                  key={item.id}
                  className="neu-card-sm flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {item.contact.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.scheduledDate} · {item.direction === 'I_OWE' ? 'Debo' : 'Me deben'}
                    </p>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <p className="font-bold text-slate-800 dark:text-white">
                      {formatMoney(item.remainingAmount, item.currency)}
                    </p>
                    <p
                      className={`text-[11px] font-medium ${
                        item.status === 'OVERDUE' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'
                      }`}
                    >
                      {formatInstallmentStatus(item.status)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Analytics Row */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="neu-card min-w-0 rounded-3xl p-5 lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Ingresos vs. Gastos (6 meses)
              </h2>
              <p className="text-xs text-slate-500">Consolidado en USD</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                Ingresos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-700 dark:bg-slate-400" />
                Gastos
              </span>
            </div>
          </div>

          <div className="neu-inset grid h-44 grid-cols-6 items-end gap-2 rounded-2xl p-3 md:h-48 md:gap-3">
            {(analytics?.monthlySeries ?? []).map((item) => {
              const incH = Math.round((item.incomeUsd / maxMonthlyVal) * 100);
              const expH = Math.round((item.expenseUsd / maxMonthlyVal) * 100);
              return (
                <div key={item.month} className="flex h-full flex-col items-center justify-end gap-2">
                  <div className="flex h-30 w-full items-end justify-center gap-1 md:h-34 md:gap-1.5">
                    <div
                      title={`Ingresos ${item.month}: ${formatMoney(item.incomeUsd, 'USD')}`}
                      className="w-3 rounded-t-md bg-emerald-600 transition-all dark:bg-emerald-500 md:w-4"
                      style={{ height: `${Math.max(incH, item.incomeUsd > 0 ? 5 : 2)}%` }}
                    />
                    <div
                      title={`Gastos ${item.month}: ${formatMoney(item.expenseUsd, 'USD')}`}
                      className="w-3 rounded-t-md bg-slate-700 transition-all dark:bg-slate-400 md:w-4"
                      style={{ height: `${Math.max(expH, item.expenseUsd > 0 ? 5 : 2)}%` }}
                    />
                  </div>
                  <span className="tabular-nums text-[10px] font-medium text-slate-500 md:text-[11px]">
                    {item.month.slice(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="neu-card min-w-0 rounded-3xl p-5 lg:col-span-2">
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">
            Gastos por categoría
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Total últimos 6 meses: {formatMoney(analytics?.totalExpensesUsd ?? 0, 'USD')}
          </p>

          <div className="space-y-3.5">
            {!analytics || analytics.expensesByCategory.length === 0 ? (
              <p className="neu-inset-sm rounded-2xl py-8 text-center text-xs text-slate-500">
                Registra gastos para ver su distribución por categoría.
              </p>
            ) : (
              analytics.expensesByCategory.slice(0, 6).map((cat) => {
                const content = (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 group-hover:text-slate-900 dark:text-slate-200 dark:group-hover:text-white">
                        {cat.name}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {formatMoney(cat.totalUsd, 'USD')} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="neu-inset-sm h-2.5 w-full overflow-hidden rounded-full p-0.5">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(cat.percentage, 100)}%`,
                          backgroundColor: cat.color || '#475569',
                        }}
                      />
                    </div>
                  </>
                );

                return (
                  <Link
                    key={cat.name}
                    to={cat.categoryId ? `/categories?selected=${cat.categoryId}` : '/transactions'}
                    className="group block space-y-1.5 rounded-xl p-1 -m-1 transition hover:bg-slate-400/5"
                  >
                    {content}
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Transaction Detail Modal (Mobile Sheet + Desktop Modal) */}
      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onDelete={handleDeleteTx}
      />

      {/* Quick Transaction / Transfer Modal */}
      <ResponsiveModal
        open={newTxOpen}
        title={modalMode === 'transfer' ? 'Transferir entre cuentas' : 'Registrar movimiento'}
        onClose={() => setNewTxOpen(false)}
      >
        {accounts.length >= 2 && (
          <div className="neu-inset mb-4 grid grid-cols-2 rounded-2xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setModalMode('tx')}
              className={`rounded-xl py-2 font-semibold transition ${
                modalMode === 'tx'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Gasto / Ingreso
            </button>
            <button
              type="button"
              onClick={() => setModalMode('transfer')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 font-semibold transition ${
                modalMode === 'transfer'
                  ? 'neu-card-sm text-sky-600 dark:text-sky-400'
                  : 'text-slate-500'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Transferir
            </button>
          </div>
        )}

        {modalMode === 'transfer' ? (
          <QuickTransferForm
            accounts={accounts}
            rates={rates}
            onSuccess={async ({ feeAmount }) => {
              setNewTxOpen(false);
              setModalMode('tx');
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
        ) : (
          <QuickTransactionForm
            accounts={accounts}
            categories={categories}
            contacts={contacts}
            rates={rates}
            autoFocusAmount
            onSuccess={async () => {
              setNewTxOpen(false);
              await invalidateAfterAccountChange(queryClient);
              toast.success('Movimiento registrado con éxito.');
            }}
          />
        )}
      </ResponsiveModal>
    </div>
  );
}
