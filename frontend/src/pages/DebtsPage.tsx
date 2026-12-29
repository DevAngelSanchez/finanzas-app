import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Check, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import type {
  Account,
  Contact,
  Currency,
  DebtDirection,
  DebtsResponse,
  ScheduleItem,
} from '../types';

export default function DebtsPage() {
  const [debtsRes, setDebtsRes] = useState<DebtsResponse | null>(null);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [activeTab, setActiveTab] = useState<'list' | 'schedule'>('list');
  const [filterDirection, setFilterDirection] = useState<string>('');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);

  const [direction, setDirection] = useState<DebtDirection>('I_OWE');
  const [contactId, setContactId] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [installmentsCount, setInstallmentsCount] = useState('1');
  const [frequency, setFrequency] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'>('MONTHLY');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [payingTarget, setPayingTarget] = useState<{
    debtId: string;
    installmentId: string;
    remaining: number;
    currency: Currency;
    label: string;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [paying, setPaying] = useState(false);

  const loadAll = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterDirection) params.set('direction', filterDirection);

    const [d, s, c, a] = await Promise.all([
      apiRequest<DebtsResponse>(`/debts?${params.toString()}`),
      apiRequest<ScheduleItem[]>('/debts/schedule'),
      apiRequest<Contact[]>('/contacts'),
      apiRequest<Account[]>('/accounts'),
    ]);
    setDebtsRes(d);
    setSchedule(s);
    setContacts(c);
    setAccounts(a);
  }, [filterDirection]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/debts', {
        method: 'POST',
        body: JSON.stringify({
          contactId,
          direction,
          principalAmount: Number(principalAmount),
          currency,
          startDate,
          dueDate: dueDate || undefined,
          installmentsCount: Number(installmentsCount) || 1,
          frequency,
          notes: notes || undefined,
        }),
      });
      setPrincipalAmount('');
      setNotes('');
      setInstallmentsCount('1');
      setMobileCreateOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el préstamo/deuda.');
    } finally {
      setSaving(false);
    }
  };

  const openPayForm = (
    debtId: string,
    installmentId: string,
    remaining: number,
    curr: Currency,
    label: string,
  ) => {
    setPayingTarget({ debtId, installmentId, remaining, currency: curr, label });
    setPayAmount(String(remaining));
  };

  const handleConfirmPay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingTarget) return;
    setPaying(true);
    setError(null);
    try {
      await apiRequest(
        `/debts/${payingTarget.debtId}/installments/${payingTarget.installmentId}/pay`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: Number(payAmount),
            accountId: payAccountId || undefined,
            createTransaction: true,
          }),
        },
      );
      setPayingTarget(null);
      setPayAmount('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/debts/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const summary = debtsRes?.summary;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-xl font-semibold text-stone-900 dark:text-white">
            Préstamos, Deudas y Agenda
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Controla lo que debes y lo que te deben con cuotas agendadas y abonos vinculados a tu historial.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 md:w-auto">
          <div className="grid flex-1 grid-cols-2 rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs dark:border-stone-800 dark:bg-stone-900 md:inline-flex md:flex-none md:rounded-lg">
            <button
              onClick={() => setActiveTab('list')}
              className={`rounded-lg px-3.5 py-2 font-medium md:rounded-md md:py-1.5 ${
                activeTab === 'list'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              Préstamos y Deudas
            </button>
            <button
              onClick={() => setActiveTab('schedule')}
              className={`rounded-lg px-3.5 py-2 font-medium md:rounded-md md:py-1.5 ${
                activeTab === 'schedule'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              Agenda de Pagos ({schedule.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileCreateOpen((v) => !v)}
            className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-stone-900 px-3 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-950 md:hidden"
          >
            <Plus className="h-4 w-4" />
            Nueva
          </button>
        </div>
      </div>

      {/* Summary Cards (2x2 on mobile, 4-col on desktop) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-4">
          <p className="text-[11px] text-stone-500 md:text-xs">Total que debo</p>
          <p className="tabular-nums mt-1 text-lg font-semibold text-rose-700 dark:text-rose-400 md:text-2xl">
            {formatMoney(summary?.totalIOweUsd ?? 0, 'USD')}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-4">
          <p className="text-[11px] text-stone-500 md:text-xs">Total que me deben</p>
          <p className="tabular-nums mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-400 md:text-2xl">
            {formatMoney(summary?.totalOwedToMeUsd ?? 0, 'USD')}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-4">
          <p className="text-[11px] text-stone-500 md:text-xs">Cuotas próximas</p>
          <p className="tabular-nums mt-1 text-lg font-semibold text-stone-900 dark:text-white md:text-2xl">
            {summary?.upcomingCount ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 dark:border-stone-800 dark:bg-stone-900/60 md:rounded-xl md:p-4">
          <p className="text-[11px] text-stone-500 md:text-xs">Cuotas vencidas</p>
          <p className="tabular-nums mt-1 text-lg font-semibold text-stone-900 dark:text-white md:text-2xl">
            {summary?.overdueCount ?? 0}
          </p>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Payment Modal (works seamlessly on mobile & desktop without scrolling!) */}
      {payingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[1px] md:items-center md:p-4"
          onClick={() => setPayingTarget(null)}
        >
          <form
            onSubmit={handleConfirmPay}
            onClick={(e) => e.stopPropagation()}
            className="safe-bottom w-full max-w-md space-y-4 rounded-t-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900 md:rounded-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                  Registrar abono / pago
                </h2>
                <p className="text-xs text-stone-500">{payingTarget.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-stone-500">
                Monto ({payingTarget.currency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base font-medium text-stone-900 outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-stone-500">Cuenta (opcional)</label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Sin especificar</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={paying}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-sm font-semibold text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950"
            >
              <Check className="h-4 w-4" />
              {paying ? 'Registrando...' : 'Confirmar pago'}
            </button>
          </form>
        </div>
      )}

      {/* Create Debt Form (Always visible on desktop, collapsible on mobile) */}
      <form
        onSubmit={handleCreate}
        className={`${
          mobileCreateOpen ? 'grid' : 'hidden md:grid'
        } gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 sm:grid-cols-2 md:rounded-xl lg:grid-cols-4 xl:grid-cols-6`}
      >
        <select
          value={direction}
          onChange={(e) => setDirection(e.target.value as DebtDirection)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="I_OWE">Debo dinero</option>
          <option value="OWED_TO_ME">Me deben dinero</option>
        </select>

        <select
          required
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="">Seleccionar contacto...</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          required
          value={principalAmount}
          onChange={(e) => setPrincipalAmount(e.target.value)}
          placeholder="Monto total"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />

        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="USD">USD ($)</option>
          <option value="VES">VES (Bs.)</option>
          <option value="USDT">USDT</option>
          <option value="EUR">EUR (€)</option>
        </select>

        <input
          type="date"
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          title="Fecha de inicio"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          title="Fecha de vencimiento"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />

        <input
          type="number"
          inputMode="numeric"
          min="1"
          max="60"
          value={installmentsCount}
          onChange={(e) => setInstallmentsCount(e.target.value)}
          placeholder="Cuotas"
          title="Número de cuotas"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />

        <select
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY')}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="MONTHLY">Mensual</option>
          <option value="BIWEEKLY">Quincenal</option>
          <option value="WEEKLY">Semanal</option>
        </select>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Concepto / nota (opcional)"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white sm:col-span-2 md:h-auto md:rounded-lg md:py-2 lg:col-span-2 xl:col-span-3"
        />

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 text-sm font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white md:h-auto md:rounded-lg md:py-2"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Guardando...' : 'Agendar'}
        </button>
      </form>

      {activeTab === 'list' ? (
        <div className="space-y-4">
          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 text-xs dark:border-stone-800 dark:bg-stone-900">
            {[
              { value: '', label: 'Todos' },
              { value: 'I_OWE', label: 'Lo que debo' },
              { value: 'OWED_TO_ME', label: 'Me deben' },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => setFilterDirection(item.value)}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  filterDirection === item.value
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {!debtsRes || debtsRes.data.length === 0 ? (
              <p className="col-span-full rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/40 md:rounded-xl">
                No hay préstamos ni deudas registrados.
              </p>
            ) : (
              debtsRes.data.map((debt) => (
                <div
                  key={debt.id}
                  className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/50 md:rounded-xl md:p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                          {debt.direction === 'I_OWE' ? 'Debo' : 'Me deben'}
                        </span>
                        <span className="text-xs text-stone-500">{debt.status}</span>
                      </div>
                      <h2 className="mt-1.5 text-base font-semibold text-stone-900 dark:text-white">
                        {debt.contact.name}
                      </h2>
                      {debt.notes && <p className="text-xs text-stone-500">{debt.notes}</p>}
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="tabular-nums text-right">
                        <p className="text-base font-semibold text-stone-900 dark:text-white">
                          {formatMoney(debt.remainingAmount, debt.currency)}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          de {formatMoney(debt.principalAmount, debt.currency)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDelete(debt.id)}
                        className="rounded p-1.5 text-stone-400 hover:bg-stone-100 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-stone-500">
                      <span>Pagado: {formatMoney(debt.totalPaid, debt.currency)}</span>
                      <span>{debt.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                      <div
                        className="h-full bg-stone-900 transition-all dark:bg-stone-200"
                        style={{ width: `${debt.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-stone-50 dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-950/70">
                    {debt.installments.map((inst, idx) => (
                      <div
                        key={inst.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            Cuota {idx + 1} · {inst.scheduledDate}
                          </span>
                          <span className="ml-2 text-[11px] text-stone-500">{inst.status}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="tabular-nums text-stone-700 dark:text-stone-200">
                            {formatMoney(inst.paidAmount, debt.currency)} /{' '}
                            {formatMoney(inst.expectedAmount, debt.currency)}
                          </span>
                          {inst.status !== 'PAID' && (
                            <button
                              onClick={() =>
                                openPayForm(
                                  debt.id,
                                  inst.id,
                                  inst.remainingAmount,
                                  debt.currency,
                                  `${debt.contact.name} — Cuota ${idx + 1} (${inst.scheduledDate})`,
                                )
                              }
                              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
                            >
                              {debt.direction === 'I_OWE' ? 'Pagar' : 'Cobrar'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Agenda Cards */}
          <div className="space-y-2.5 md:hidden">
            {schedule.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/50">
                <CalendarClock className="mx-auto mb-2 h-6 w-6 text-stone-400" />
                No tienes pagos ni cobros pendientes en la agenda.
              </div>
            ) : (
              schedule.map((item) => (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10px] font-medium ${
                          item.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            : 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                        }`}
                      >
                        {item.status === 'OVERDUE' ? 'Vencido' : item.scheduledDate}
                      </span>
                      <p className="mt-1.5 text-sm font-semibold text-stone-900 dark:text-white">
                        {item.contact.name}
                      </p>
                      <p className="text-xs text-stone-500">
                        {item.direction === 'I_OWE' ? 'Pago (Debo)' : 'Cobro (Me deben)'} ·{' '}
                        {item.scheduledDate}
                      </p>
                    </div>
                    <p className="tabular-nums text-base font-semibold text-stone-900 dark:text-white">
                      {formatMoney(item.remainingAmount, item.currency)}
                    </p>
                  </div>

                  <button
                    onClick={() =>
                      openPayForm(
                        item.debtLoanId,
                        item.id,
                        item.remainingAmount,
                        item.currency,
                        `${item.contact.name} (${item.scheduledDate})`,
                      )
                    }
                    className="flex min-h-[42px] w-full items-center justify-center rounded-xl bg-stone-900 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-950"
                  >
                    {item.direction === 'I_OWE' ? 'Registrar pago' : 'Registrar cobro'}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Desktop Agenda Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900/50 md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
                <tr>
                  <th className="px-4 py-3">Fecha Programada</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Pendiente</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {schedule.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-stone-500">
                      <CalendarClock className="mx-auto mb-2 h-6 w-6 text-stone-400" />
                      No tienes pagos ni cobros pendientes en la agenda.
                    </td>
                  </tr>
                ) : (
                  schedule.map((item) => (
                    <tr key={item.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/80">
                      <td className="tabular-nums px-4 py-3 text-xs text-stone-700 dark:text-stone-200">
                        {item.scheduledDate}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-stone-900 dark:text-white">
                          {item.contact.name}
                        </p>
                        {item.notes && <p className="text-xs text-stone-500">{item.notes}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600 dark:text-stone-300">
                        {item.direction === 'I_OWE' ? 'Pago (Debo)' : 'Cobro (Me deben)'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            item.status === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                          }`}
                        >
                          {item.status === 'OVERDUE' ? 'Vencido' : item.status}
                        </span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-medium text-stone-900 dark:text-white">
                        {formatMoney(item.remainingAmount, item.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() =>
                            openPayForm(
                              item.debtLoanId,
                              item.id,
                              item.remainingAmount,
                              item.currency,
                              `${item.contact.name} (${item.scheduledDate})`,
                            )
                          }
                          className="rounded-md bg-stone-900 px-3 py-1 text-xs font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
                        >
                          {item.direction === 'I_OWE' ? 'Registrar pago' : 'Registrar cobro'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
