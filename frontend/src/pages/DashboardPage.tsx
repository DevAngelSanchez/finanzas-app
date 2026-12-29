import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import type {
  Account,
  AnalyticsResponse,
  LatestRates,
  ScheduleItem,
  TransactionsResponse,
} from '../types';

export default function DashboardPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [txData, setTxData] = useState<TransactionsResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [rates, setRates] = useState<LatestRates | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadData = async () => {
    const [acc, txs, an, sch, r] = await Promise.all([
      apiRequest<Account[]>('/accounts'),
      apiRequest<TransactionsResponse>('/transactions?limit=5'),
      apiRequest<AnalyticsResponse>('/transactions/analytics?months=6'),
      apiRequest<ScheduleItem[]>('/debts/schedule'),
      apiRequest<LatestRates>('/exchange-rates/latest'),
    ]);
    setAccounts(acc);
    setTxData(txs);
    setAnalytics(an);
    setSchedule(sch.slice(0, 5));
    setRates(r);
  };

  useEffect(() => {
    void loadData().catch(() => {});
  }, []);

  const handleSyncBcv = async () => {
    setSyncing(true);
    try {
      await apiRequest('/exchange-rates/sync', { method: 'POST' });
      const latest = await apiRequest<LatestRates>('/exchange-rates/latest');
      setRates(latest);
    } finally {
      setSyncing(false);
    }
  };

  const summary = txData?.summary;
  const maxMonthlyVal = Math.max(
    ...(analytics?.monthlySeries.flatMap((m) => [m.incomeUsd, m.expenseUsd]) ?? [0]),
    1,
  );

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Mobile Hero Balance Card (Dedicated Mobile UI) */}
      <section className="space-y-3 md:hidden">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900/70">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">Balance Neto</p>
            <button
              onClick={handleSyncBcv}
              disabled={syncing}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-600 active:bg-stone-200 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-300"
            >
              <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
              BCV
            </button>
          </div>

          <p className="tabular-nums mt-1 text-3xl font-bold tracking-tight text-stone-900 dark:text-white">
            {formatMoney(summary?.netUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-stone-500">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-100 pt-3.5 dark:border-stone-800">
            <div>
              <p className="text-[11px] text-stone-500">Ingresos</p>
              <p className="tabular-nums text-base font-semibold text-emerald-700 dark:text-emerald-400">
                {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-stone-500">Gastos</p>
              <p className="tabular-nums text-base font-semibold text-rose-700 dark:text-rose-400">
                {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Thumb Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to="/scan"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 text-sm font-medium text-stone-50 active:scale-[0.98] dark:bg-stone-100 dark:text-stone-950"
          >
            <Camera className="h-4 w-4" />
            Escanear Recibo
          </Link>
          <Link
            to="/transactions?new=1"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium text-stone-900 active:scale-[0.98] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            <Plus className="h-4 w-4" />
            Movimiento
          </Link>
        </div>
      </section>

      {/* Desktop Header + KPI Strip */}
      <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Resumen
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Balance consolidado en USD con anclaje histórico a tasas BCV.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSyncBcv}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar BCV'}
          </button>
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
          >
            Escanear recibo (IA)
          </Link>
          <Link
            to="/transactions"
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
          >
            Registrar movimiento
          </Link>
        </div>
      </div>

      <section className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">Balance Neto</p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-stone-900 dark:text-white">
            {formatMoney(summary?.netUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-stone-500">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">Ingresos Totales</p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-stone-500">
            {formatMoney(summary?.totalIncomeVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">Gastos Totales</p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-rose-700 dark:text-rose-400">
            {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-stone-500">
            {formatMoney(summary?.totalExpenseVes ?? 0, 'VES')}
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">BCV Dólar Hoy</p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-stone-900 dark:text-white">
            {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {accounts.length} cuentas activas · {txData?.total ?? 0} movimientos
          </p>
        </div>
      </section>

      {/* Recent Activity & Upcoming Payments (prioritized first on mobile) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3.5 dark:border-stone-800 md:px-5">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-white">
              Últimos movimientos
            </h2>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white"
            >
              Ver todos
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
            {!txData || txData.data.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-stone-500">
                Aún no tienes movimientos registrados.
              </p>
            ) : (
              txData.data.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm md:px-5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                      {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {tx.transactionDate.slice(0, 10)}
                      {tx.contact ? ` · ${tx.contact.name}` : ''}
                    </p>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <p
                      className={`font-semibold ${
                        tx.type === 'INCOME'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-stone-900 dark:text-white'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatMoney(tx.amountUsd, 'USD')}
                    </p>
                    <p className="text-[11px] text-stone-500">{formatMoney(tx.amountVes, 'VES')}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3.5 dark:border-stone-800 md:px-5">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-white">
              Próximos pagos y cobros
            </h2>
            <Link
              to="/debts"
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white"
            >
              Ver agenda
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
            {schedule.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-stone-500">
                No tienes pagos ni cobros pendientes próximos.
              </p>
            ) : (
              schedule.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm md:px-5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                      {item.contact.name}
                    </p>
                    <p className="text-xs text-stone-500">
                      {item.scheduledDate} · {item.direction === 'I_OWE' ? 'Debo' : 'Me deben'}
                    </p>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <p className="font-semibold text-stone-900 dark:text-white">
                      {formatMoney(item.remainingAmount, item.currency)}
                    </p>
                    <p
                      className={`text-[11px] ${
                        item.status === 'OVERDUE' ? 'text-rose-600 dark:text-rose-400' : 'text-stone-500'
                      }`}
                    >
                      {item.status === 'OVERDUE' ? 'Vencido' : 'Programado'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Analytics Row */}
      <div className="grid gap-5 lg:grid-cols-5">
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-5 lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-white">
                Ingresos vs. Gastos (6 meses)
              </h2>
              <p className="text-xs text-stone-500">Consolidado en USD</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-stone-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500" />
                Ingresos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-stone-800 dark:bg-stone-400" />
                Gastos
              </span>
            </div>
          </div>

          <div className="grid h-44 grid-cols-6 items-end gap-2 pt-3 md:h-48 md:gap-3">
            {(analytics?.monthlySeries ?? []).map((item) => {
              const incH = Math.round((item.incomeUsd / maxMonthlyVal) * 100);
              const expH = Math.round((item.expenseUsd / maxMonthlyVal) * 100);
              return (
                <div key={item.month} className="flex h-full flex-col items-center justify-end gap-2">
                  <div className="flex h-32 w-full items-end justify-center gap-1 md:h-36 md:gap-1.5">
                    <div
                      title={`Ingresos ${item.month}: ${formatMoney(item.incomeUsd, 'USD')}`}
                      className="w-3 rounded-t bg-emerald-600 transition-all dark:bg-emerald-500 md:w-4"
                      style={{ height: `${Math.max(incH, item.incomeUsd > 0 ? 4 : 1)}%` }}
                    />
                    <div
                      title={`Gastos ${item.month}: ${formatMoney(item.expenseUsd, 'USD')}`}
                      className="w-3 rounded-t bg-stone-800 transition-all dark:bg-stone-400 md:w-4"
                      style={{ height: `${Math.max(expH, item.expenseUsd > 0 ? 4 : 1)}%` }}
                    />
                  </div>
                  <span className="tabular-nums text-[10px] text-stone-500 md:text-[11px]">
                    {item.month.slice(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-white">
            Gastos por categoría
          </h2>
          <p className="mb-4 text-xs text-stone-500">
            Total últimos 6 meses: {formatMoney(analytics?.totalExpensesUsd ?? 0, 'USD')}
          </p>

          <div className="space-y-3">
            {!analytics || analytics.expensesByCategory.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-500">
                Registra gastos para ver su distribución por categoría.
              </p>
            ) : (
              analytics.expensesByCategory.slice(0, 6).map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-stone-700 dark:text-stone-200">{cat.name}</span>
                    <span className="tabular-nums text-stone-500 dark:text-stone-400">
                      {formatMoney(cat.totalUsd, 'USD')} ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(cat.percentage, 100)}%`,
                        backgroundColor: cat.color || '#57534e',
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
