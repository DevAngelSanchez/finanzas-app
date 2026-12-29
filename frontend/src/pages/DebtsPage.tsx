import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarClock, Check, Plus, Trash2, X } from 'lucide-react';
import MobileSheet from '../components/MobileSheet';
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
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">
            Préstamos, Deudas y Agenda
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Controla lo que debes y lo que te deben con cuotas agendadas y abonos vinculados a tu historial.
          </p>
        </div>

        <div className="flex w-full items-center gap-2.5 md:w-auto">
          <div className="neu-inset grid flex-1 grid-cols-2 rounded-2xl p-1 text-xs md:inline-flex md:flex-none">
            <button
              onClick={() => setActiveTab('list')}
              className={`rounded-xl px-4 py-2 font-semibold ${
                activeTab === 'list'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Préstamos y Deudas
            </button>
            <button
              onClick={() => setActiveTab('schedule')}
              className={`rounded-xl px-4 py-2 font-semibold ${
                activeTab === 'schedule'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Agenda de Pagos ({schedule.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileCreateOpen(true)}
            className="neu-btn-primary flex h-10 shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold md:hidden"
          >
            <Plus className="h-4 w-4" />
            Nueva
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="neu-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 md:text-xs">Total que debo</p>
          <p className="tabular-nums mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 md:text-2xl">
            {formatMoney(summary?.totalIOweUsd ?? 0, 'USD')}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 md:text-xs">Total que me deben</p>
          <p className="tabular-nums mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400 md:text-2xl">
            {formatMoney(summary?.totalOwedToMeUsd ?? 0, 'USD')}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 md:text-xs">Cuotas próximas</p>
          <p className="tabular-nums mt-1 text-lg font-bold text-slate-900 dark:text-white md:text-2xl">
            {summary?.upcomingCount ?? 0}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 md:text-xs">Cuotas vencidas</p>
          <p className="tabular-nums mt-1 text-lg font-bold text-slate-900 dark:text-white md:text-2xl">
            {summary?.overdueCount ?? 0}
          </p>
        </div>
      </section>

      {error && (
        <div className="neu-inset-sm rounded-2xl px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Payment Modal */}
      {payingTarget && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4"
          onClick={() => setPayingTarget(null)}
        >
          <form
            onSubmit={handleConfirmPay}
            onClick={(e) => e.stopPropagation()}
            className="neu-card neu-sheet-enter safe-bottom w-full max-w-md space-y-4 rounded-t-3xl p-5 md:rounded-3xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  Registrar abono / pago
                </h2>
                <p className="text-xs text-slate-500">{payingTarget.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingTarget(null)}
                className="neu-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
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
                className="neu-input h-11 w-full rounded-xl px-3.5 text-base font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Cuenta (opcional)</label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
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
              className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold"
            >
              <Check className="h-4 w-4" />
              {paying ? 'Registrando...' : 'Confirmar pago'}
            </button>
          </form>
        </div>
      )}

      {/* Desktop Create Debt Form */}
      <form
        onSubmit={handleCreate}
        className="neu-card hidden gap-3 rounded-3xl p-5 md:grid lg:grid-cols-4 xl:grid-cols-6"
      >
        <select
          value={direction}
          onChange={(e) => setDirection(e.target.value as DebtDirection)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="I_OWE">Debo dinero</option>
          <option value="OWED_TO_ME">Me deben dinero</option>
        </select>

        <select
          required
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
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
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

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
          type="date"
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

        <input
          type="number"
          inputMode="numeric"
          min="1"
          max="60"
          value={installmentsCount}
          onChange={(e) => setInstallmentsCount(e.target.value)}
          placeholder="Cuotas"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

        <select
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY')}
          className="neu-input h-10 rounded-xl px-3 text-sm"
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
          className="neu-input h-10 rounded-xl px-3 text-sm lg:col-span-2 xl:col-span-3"
        />

        <button
          type="submit"
          disabled={saving}
          className="neu-btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Guardando...' : 'Agendar'}
        </button>
      </form>

      {/* Mobile Bottom Sheet Create Debt Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title="Nuevo préstamo o deuda"
        subtitle="Programa cuotas o fecha única de pago"
        onClose={() => setMobileCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-sm">
            <button
              type="button"
              onClick={() => setDirection('I_OWE')}
              className={`rounded-xl py-2 font-semibold ${
                direction === 'I_OWE'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Debo dinero
            </button>
            <button
              type="button"
              onClick={() => setDirection('OWED_TO_ME')}
              className={`rounded-xl py-2 font-semibold ${
                direction === 'OWED_TO_ME'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Me deben
            </button>
          </div>

          <select
            required
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="neu-input h-11 w-full rounded-xl px-3 text-sm"
          >
            <option value="">Seleccionar contacto...</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={principalAmount}
              onChange={(e) => setPrincipalAmount(e.target.value)}
              placeholder="Monto total"
              className="neu-input h-11 rounded-xl px-3.5 text-base font-semibold"
            />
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

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Inicio</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Vencimiento</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="60"
              value={installmentsCount}
              onChange={(e) => setInstallmentsCount(e.target.value)}
              placeholder="Cuotas"
              className="neu-input h-11 rounded-xl px-3.5 text-base"
            />
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY')}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="MONTHLY">Mensual</option>
              <option value="BIWEEKLY">Quincenal</option>
              <option value="WEEKLY">Semanal</option>
            </select>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Concepto / nota (opcional)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />

          <button
            type="submit"
            disabled={saving}
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Agendar préstamo / deuda'}
          </button>
        </form>
      </MobileSheet>

      {activeTab === 'list' ? (
        <div className="space-y-4">
          <div className="neu-inset inline-flex rounded-2xl p-1 text-xs">
            {[
              { value: '', label: 'Todos' },
              { value: 'I_OWE', label: 'Lo que debo' },
              { value: 'OWED_TO_ME', label: 'Me deben' },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => setFilterDirection(item.value)}
                className={`rounded-xl px-3.5 py-1.5 font-semibold ${
                  filterDirection === item.value
                    ? 'neu-card-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {!debtsRes || debtsRes.data.length === 0 ? (
              <p className="neu-inset col-span-full rounded-2xl p-8 text-center text-xs text-slate-500">
                No hay préstamos ni deudas registrados.
              </p>
            ) : (
              debtsRes.data.map((debt) => (
                <div key={debt.id} className="neu-card space-y-4 rounded-3xl p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="neu-inset-sm rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {debt.direction === 'I_OWE' ? 'Debo' : 'Me deben'}
                        </span>
                        <span className="text-xs text-slate-500">{debt.status}</span>
                      </div>
                      <h2 className="mt-2 text-base font-bold text-slate-800 dark:text-white">
                        {debt.contact.name}
                      </h2>
                      {debt.notes && <p className="text-xs text-slate-500">{debt.notes}</p>}
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="tabular-nums text-right">
                        <p className="text-base font-bold text-slate-900 dark:text-white">
                          {formatMoney(debt.remainingAmount, debt.currency)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          de {formatMoney(debt.principalAmount, debt.currency)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDelete(debt.id)}
                        className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex justify-between text-[11px] text-slate-500">
                      <span>Pagado: {formatMoney(debt.totalPaid, debt.currency)}</span>
                      <span className="font-semibold">{debt.progressPercent}%</span>
                    </div>
                    <div className="neu-inset-sm h-2.5 w-full overflow-hidden rounded-full p-0.5">
                      <div
                        className="h-full rounded-full bg-slate-700 transition-all dark:bg-slate-200"
                        style={{ width: `${debt.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {debt.installments.map((inst, idx) => (
                      <div
                        key={inst.id}
                        className="neu-card-sm flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Cuota {idx + 1} · {inst.scheduledDate}
                          </span>
                          <span className="ml-2 text-[11px] text-slate-500">{inst.status}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="tabular-nums text-slate-700 dark:text-slate-200">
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
                              className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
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
          <div className="space-y-3 md:hidden">
            {schedule.length === 0 ? (
              <div className="neu-inset rounded-2xl p-8 text-center text-xs text-slate-500">
                <CalendarClock className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                No tienes pagos ni cobros pendientes en la agenda.
              </div>
            ) : (
              schedule.map((item) => (
                <div key={item.id} className="neu-card space-y-3 rounded-3xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`neu-inset-sm inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          item.status === 'OVERDUE'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {item.status === 'OVERDUE' ? 'Vencido' : item.scheduledDate}
                      </span>
                      <p className="mt-1.5 text-sm font-bold text-slate-800 dark:text-white">
                        {item.contact.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.direction === 'I_OWE' ? 'Pago (Debo)' : 'Cobro (Me deben)'} ·{' '}
                        {item.scheduledDate}
                      </p>
                    </div>
                    <p className="tabular-nums text-base font-bold text-slate-900 dark:text-white">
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
                    className="neu-btn-primary flex min-h-[44px] w-full items-center justify-center rounded-2xl text-xs font-semibold"
                  >
                    {item.direction === 'I_OWE' ? 'Registrar pago' : 'Registrar cobro'}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Desktop Agenda Table */}
          <div className="neu-card hidden overflow-x-auto rounded-3xl p-2 md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b neu-divider text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha Programada</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Pendiente</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y neu-divider">
                {schedule.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      <CalendarClock className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                      No tienes pagos ni cobros pendientes en la agenda.
                    </td>
                  </tr>
                ) : (
                  schedule.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-400/5">
                      <td className="tabular-nums px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {item.scheduledDate}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800 dark:text-white">
                          {item.contact.name}
                        </p>
                        {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {item.direction === 'I_OWE' ? 'Pago (Debo)' : 'Cobro (Me deben)'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`neu-inset-sm rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            item.status === 'OVERDUE'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.status === 'OVERDUE' ? 'Vencido' : item.status}
                        </span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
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
                          className="neu-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold"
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
