import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import MobileSheet from '../components/MobileSheet';
import QuickDebtForm from '../components/QuickDebtForm';
import ResponsiveModal from '../components/ResponsiveModal';
import { useToast } from '../context/ToastContext';
import { apiRequest, apiUpload } from '../lib/api';
import { formatMoney } from '../lib/currency';
import {
  convertCurrencyAmount,
  formatDebtStatus,
  formatInstallmentStatus,
} from '../lib/debtStatus';
import { formatNumberForInput, parseDecimal, sanitizeDecimalInput } from '../lib/number';
import {
  invalidateAfterDebtChange,
  useAccountsQuery,
  useContactsQuery,
  useDebtScheduleQuery,
  useDebtsQuery,
  useLatestRatesQuery,
} from '../lib/queries';
import type { Currency, DebtDirection, DebtLoan } from '../types';

const CURRENCIES: Currency[] = ['USD', 'VES', 'USDT', 'EUR'];

export default function DebtsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'list' | 'schedule'>('list');
  const [listFilter, setListFilter] = useState<'ALL' | 'I_OWE' | 'OWED_TO_ME' | 'PAID'>('ALL');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [showDesktopForm, setShowDesktopForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingDebtId, setDeletingDebtId] = useState<string | null>(null);

  const { data: debtsRes = null } = useDebtsQuery('');
  const { data: schedule = [] } = useDebtScheduleQuery();
  const { data: contacts = [] } = useContactsQuery();
  const { data: accounts = [] } = useAccountsQuery();
  const { data: rates = null } = useLatestRatesQuery();

  const [payingTarget, setPayingTarget] = useState<{
    debtId: string;
    installmentId: string;
    remaining: number;
    totalDebtRemaining: number;
    allowOverpayment: boolean;
    currency: Currency;
    direction: DebtDirection;
    label: string;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payCurrency, setPayCurrency] = useState<Currency>('USD');
  const [payReceivedAmount, setPayReceivedAmount] = useState('');
  const [payEditSource, setPayEditSource] = useState<'debt' | 'received'>('debt');
  const [payManualRate, setPayManualRate] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payReference, setPayReference] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payReceiptFile, setPayReceiptFile] = useState<File | null>(null);
  const [payReceiptPreview, setPayReceiptPreview] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  // Edit debt & schedule modal state
  const [editingDebt, setEditingDebt] = useState<DebtLoan | null>(null);
  const [editDirection, setEditDirection] = useState<DebtDirection>('I_OWE');
  const [editContactId, setEditContactId] = useState('');
  const [editCurrency, setEditCurrency] = useState<Currency>('USD');
  const [editTotalAmount, setEditTotalAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAllowOverpayment, setEditAllowOverpayment] = useState(false);
  const [editConversionNote, setEditConversionNote] = useState<string | null>(null);
  const [editInstallments, setEditInstallments] = useState<
    Array<{ id: string; scheduledDate: string; expectedAmount: string; paidAmount: number }>
  >([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const isPayCrossCurrency = Boolean(payingTarget && payCurrency !== payingTarget.currency);

  // Bidirectional auto-conversion when payment currency differs from debt currency
  useEffect(() => {
    if (!payingTarget || !isPayCrossCurrency) return;
    const manRate = payManualRate ? parseDecimal(payManualRate) : undefined;
    const validManualRate = manRate && Number.isFinite(manRate) && manRate > 0 ? manRate : undefined;

    if (payEditSource === 'debt') {
      const amt = parseDecimal(payAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        setPayReceivedAmount('');
        return;
      }
      const conv = convertCurrencyAmount(
        amt,
        payingTarget.currency,
        payCurrency,
        rates,
        validManualRate,
      );
      if (conv) {
        setPayReceivedAmount(formatNumberForInput(conv.converted));
      }
    } else {
      const recAmt = parseDecimal(payReceivedAmount);
      if (!Number.isFinite(recAmt) || recAmt <= 0) {
        setPayAmount('');
        return;
      }
      const conv = convertCurrencyAmount(
        recAmt,
        payCurrency,
        payingTarget.currency,
        rates,
        validManualRate,
      );
      if (conv) {
        setPayAmount(formatNumberForInput(conv.converted));
      }
    }
  }, [
    payingTarget,
    isPayCrossCurrency,
    payAmount,
    payReceivedAmount,
    payCurrency,
    payManualRate,
    rates,
    payEditSource,
  ]);

  const openEditDebt = (debt: DebtLoan) => {
    setEditingDebt(debt);
    setEditDirection(debt.direction);
    setEditContactId(debt.contact.id);
    setEditCurrency(debt.currency);
    setEditTotalAmount(formatNumberForInput(debt.principalAmount));
    setEditNotes(debt.notes ?? '');
    setEditAllowOverpayment(Boolean(debt.allowOverpayment));
    setEditConversionNote(null);
    setEditInstallments(
      debt.installments.map((inst) => ({
        id: inst.id,
        scheduledDate: inst.scheduledDate,
        expectedAmount: formatNumberForInput(inst.expectedAmount),
        paidAmount: inst.paidAmount,
      })),
    );
    setEditError(null);
  };

  const handleEditCurrencyChange = (nextCurrency: Currency) => {
    if (nextCurrency === editCurrency) return;
    const prevCurrency = editCurrency;
    setEditCurrency(nextCurrency);

    // Convert all installments (including already-paid amounts) using latest rates
    let lastRateUsed = 0;
    const convertedRows = editInstallments.map((row) => {
      const currentAmt = parseDecimal(row.expectedAmount);
      let nextExpectedStr = row.expectedAmount;
      let nextPaid = row.paidAmount;

      if (Number.isFinite(currentAmt) && currentAmt > 0) {
        const conv = convertCurrencyAmount(currentAmt, prevCurrency, nextCurrency, rates);
        if (conv) {
          lastRateUsed = conv.rateUsed;
          nextExpectedStr = formatNumberForInput(conv.converted);
        }
      }

      if (row.paidAmount > 0) {
        const convPaid = convertCurrencyAmount(row.paidAmount, prevCurrency, nextCurrency, rates);
        if (convPaid) {
          lastRateUsed = convPaid.rateUsed;
          nextPaid = convPaid.converted;
        }
      }

      return { ...row, expectedAmount: nextExpectedStr, paidAmount: nextPaid };
    });

    setEditInstallments(convertedRows);
    const nextSum = convertedRows.reduce((acc, r) => acc + (parseDecimal(r.expectedAmount) || 0), 0);
    setEditTotalAmount(formatNumberForInput(Math.round(nextSum * 100) / 100));
    setEditConversionNote(
      lastRateUsed > 0
        ? `Montos convertidos de ${prevCurrency} a ${nextCurrency} (tasa ref. ${lastRateUsed.toFixed(2)}). Puedes ajustarlos manualmente.`
        : null,
    );
  };

  const handleEditTotalChange = (raw: string) => {
    const formatted = sanitizeDecimalInput(raw);
    setEditTotalAmount(formatted);
    const nextTotal = parseDecimal(formatted);
    if (!Number.isFinite(nextTotal) || nextTotal <= 0) return;

    const totalAlreadyPaid = Math.round(
      editInstallments.reduce((acc, r) => acc + r.paidAmount, 0) * 100,
    ) / 100;

    const editableIndices = editInstallments
      .map((r, idx) =>
        r.paidAmount > 0 && r.paidAmount >= parseDecimal(r.expectedAmount) ? -1 : idx,
      )
      .filter((idx) => idx >= 0);

    if (editableIndices.length === 0) return;

    const remainingToDistribute = Math.max(Math.round((nextTotal - totalAlreadyPaid) * 100) / 100, 0);
    const baseEach = Math.floor((remainingToDistribute / editableIndices.length) * 100) / 100;
    const remainder =
      Math.round((remainingToDistribute - baseEach * editableIndices.length) * 100) / 100;

    setEditInstallments((prev) =>
      prev.map((row, idx) => {
        const pos = editableIndices.indexOf(idx);
        if (pos === -1) return row;
        const share =
          pos === editableIndices.length - 1 ? Math.round((baseEach + remainder) * 100) / 100 : baseEach;
        const val = Math.round((row.paidAmount + share) * 100) / 100;
        return { ...row, expectedAmount: formatNumberForInput(val) };
      }),
    );
  };

  const handleUpdateDebt = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingDebt) return;

    const parsedInstallments = editInstallments.map((inst) => ({
      id: inst.id,
      scheduledDate: inst.scheduledDate,
      expectedAmount: parseDecimal(inst.expectedAmount),
      paidAmount: inst.paidAmount,
    }));

    let totalExpected = 0;
    let totalPaid = 0;
    for (const inst of parsedInstallments) {
      if (!Number.isFinite(inst.expectedAmount) || inst.expectedAmount < 0) {
        setEditError('Cada cuota debe tener un monto válido.');
        return;
      }
      totalExpected += inst.expectedAmount;
      totalPaid += inst.paidAmount;
    }

    if (totalExpected <= 0) {
      setEditError('El monto total debe ser mayor a 0.');
      return;
    }
    if (totalExpected + 0.01 < totalPaid) {
      setEditError(
        `El monto total (${formatMoney(totalExpected, editCurrency)}) no puede ser menor a lo ya abonado (${formatMoney(totalPaid, editCurrency)}).`,
      );
      return;
    }

    setEditError(null);
    setSavingEdit(true);
    try {
      await apiRequest(`/debts/${editingDebt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          direction: editDirection,
          contactId: editContactId,
          currency: editCurrency,
          allowOverpayment: editAllowOverpayment,
          notes: editNotes,
          installments: parsedInstallments.map(({ id, scheduledDate, expectedAmount }) => ({
            id,
            scheduledDate,
            expectedAmount,
          })),
        }),
      });
      setEditingDebt(null);
      await invalidateAfterDebtChange(queryClient);
      toast.success('Préstamo y agenda de pagos actualizados.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'No se pudo actualizar la deuda.');
    } finally {
      setSavingEdit(false);
    }
  };

  const openPayForm = (
    debtId: string,
    installmentId: string,
    remaining: number,
    totalDebtRemaining: number,
    allowOverpayment: boolean,
    curr: Currency,
    direction: DebtDirection,
    label: string,
  ) => {
    setPayingTarget({
      debtId,
      installmentId,
      remaining,
      totalDebtRemaining,
      allowOverpayment,
      currency: curr,
      direction,
      label,
    });
    setPayAmount(formatNumberForInput(remaining));
    setPayCurrency(curr);
    setPayReceivedAmount('');
    setPayEditSource('debt');
    setPayManualRate('');
    setPayAccountId('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayReference('');
    setPayNotes('');
    setPayReceiptFile(null);
    setPayReceiptPreview(null);
    setError(null);
  };

  const handlePayReceiptSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPayReceiptFile(file);
    setPayReceiptPreview(URL.createObjectURL(file));
  };

  const handleConfirmPay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingTarget) return;
    const parsed = parseDecimal(payAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Ingresa un monto de abono válido.');
      return;
    }

    const parsedReceived = isPayCrossCurrency ? parseDecimal(payReceivedAmount) : undefined;
    if (isPayCrossCurrency && (!Number.isFinite(parsedReceived) || (parsedReceived ?? 0) <= 0)) {
      setError(`Ingresa el monto real en ${payCurrency}.`);
      return;
    }

    const parsedRate = payManualRate ? parseDecimal(payManualRate) : undefined;

    setPaying(true);
    setError(null);
    try {
      let receiptId: string | undefined;
      if (payReceiptFile) {
        const formData = new FormData();
        formData.append('file', payReceiptFile);
        const uploaded = await apiUpload<{ id: string }>('/receipts/upload', formData);
        receiptId = uploaded.id;
      }

      await apiRequest(
        `/debts/${payingTarget.debtId}/installments/${payingTarget.installmentId}/pay`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: parsed,
            paymentCurrency: payCurrency,
            paymentAmount: isPayCrossCurrency ? parsedReceived : undefined,
            paymentDate: payDate,
            accountId: payAccountId || undefined,
            manualRate: parsedRate && Number.isFinite(parsedRate) ? parsedRate : undefined,
            reference: payReference.trim() || undefined,
            notes: payNotes.trim() || undefined,
            receiptId,
            createTransaction: true,
          }),
        },
      );
      setPayingTarget(null);
      setPayAmount('');
      setPayReceiptFile(null);
      setPayReceiptPreview(null);
      await invalidateAfterDebtChange(queryClient);
      toast.success('Abono registrado correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDebtId) return;
    await apiRequest(`/debts/${deletingDebtId}`, { method: 'DELETE' });
    setDeletingDebtId(null);
    await invalidateAfterDebtChange(queryClient);
    toast.success('Deuda / préstamo eliminado correctamente.');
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
            Controla lo que debes y lo que te deben con cuotas agendadas y abonos vinculados.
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

          <button
            type="button"
            onClick={() => setShowDesktopForm((v) => !v)}
            className="neu-btn-primary hidden h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold md:inline-flex"
          >
            {showDesktopForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showDesktopForm ? 'Ocultar formulario' : 'Nueva deuda / préstamo'}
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

      {/* Desktop Simplified Form */}
      {showDesktopForm && (
        <div className="neu-card hidden rounded-3xl p-5 md:block">
          <QuickDebtForm
            contacts={contacts}
            onSuccess={async () => {
              setShowDesktopForm(false);
              await invalidateAfterDebtChange(queryClient);
              toast.success('Préstamo / deuda registrado con éxito.');
            }}
          />
        </div>
      )}

      {/* Mobile Bottom Sheet Create Debt Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title="Nuevo préstamo o deuda"
        subtitle="Rápido en 2 pasos con cuotas automáticas"
        onClose={() => setMobileCreateOpen(false)}
      >
        <QuickDebtForm
          contacts={contacts}
          autoFocusAmount
          onSuccess={async () => {
            setMobileCreateOpen(false);
            await invalidateAfterDebtChange(queryClient);
            toast.success('Préstamo / deuda registrado con éxito.');
          }}
        />
      </MobileSheet>

      {/* Payment Modal (Multi-currency + Reference + Optional Receipt Photo) */}
      <ResponsiveModal
        open={Boolean(payingTarget)}
        title={
          payingTarget?.direction === 'I_OWE' ? 'Registrar pago de deuda' : 'Registrar cobro de préstamo'
        }
        subtitle={payingTarget?.label}
        onClose={() => setPayingTarget(null)}
        maxWidthClass="md:max-w-md"
      >
        {payingTarget && (
          <form onSubmit={handleConfirmPay} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Cuenta donde {payingTarget.direction === 'I_OWE' ? 'sale' : 'entra'} el dinero (opcional)
              </label>
              <select
                value={payAccountId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPayAccountId(id);
                  const acc = accounts.find((a) => a.id === id);
                  if (acc) {
                    setPayCurrency(acc.currency);
                    setPayEditSource('debt');
                  }
                }}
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

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-500">Moneda del pago</label>
              <div className="grid grid-cols-4 gap-1.5">
                {CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setPayCurrency(c);
                      setPayEditSource('debt');
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-bold transition ${
                      payCurrency === c
                        ? 'neu-inset text-slate-900 dark:text-white'
                        : 'neu-btn text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Monto abonado a la deuda ({payingTarget.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={payAmount}
                onChange={(e) => {
                  setPayEditSource('debt');
                  setPayAmount(sanitizeDecimalInput(e.target.value));
                }}
                className="neu-input tabular-nums h-11 w-full rounded-xl px-3.5 text-base font-semibold"
              />
              {(() => {
                const parsedAmt = parseDecimal(payAmount);
                if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) return null;
                if (parsedAmt > payingTarget.totalDebtRemaining + 0.005) {
                  if (!payingTarget.allowOverpayment) {
                    return (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        Supera el saldo pendiente total de la deuda (
                        {formatMoney(payingTarget.totalDebtRemaining, payingTarget.currency)}).
                      </p>
                    );
                  }
                  const credit =
                    Math.round((parsedAmt - payingTarget.totalDebtRemaining) * 100) / 100;
                  return (
                    <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Se liquidará la deuda y quedará un saldo a favor de{' '}
                      {formatMoney(credit, payingTarget.currency)}.
                    </p>
                  );
                }
                if (parsedAmt > payingTarget.remaining + 0.005) {
                  return (
                    <p className="mt-1 text-[11px] text-sky-700 dark:text-sky-400">
                      El excedente (
                      {formatMoney(
                        Math.round((parsedAmt - payingTarget.remaining) * 100) / 100,
                        payingTarget.currency,
                      )}
                      ) se aplicará automáticamente a las siguientes cuotas pendientes.
                    </p>
                  );
                }
                return null;
              })()}
            </div>

            {isPayCrossCurrency && (
              <div className="neu-inset-sm space-y-2.5 rounded-2xl p-3.5">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Equivalencia en {payCurrency} (se registrará en tu cuenta)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Monto real ({payCurrency})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={payReceivedAmount}
                      onChange={(e) => {
                        setPayEditSource('received');
                        setPayReceivedAmount(sanitizeDecimalInput(e.target.value));
                      }}
                      placeholder="0,00"
                      className="neu-input tabular-nums h-10 w-full rounded-xl px-3 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Tasa manual (opcional)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={payManualRate}
                      onChange={(e) => {
                        setPayManualRate(sanitizeDecimalInput(e.target.value));
                      }}
                      placeholder="Tasa del día"
                      className="neu-input tabular-nums h-10 w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Fecha</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="neu-input h-10 w-full rounded-xl px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Referencia (opcional)</label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="Nro. operación"
                  className="neu-input h-10 w-full rounded-xl px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Nota (opcional)</label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Ej. Pago Móvil cuota 1"
                className="neu-input h-10 w-full rounded-xl px-3 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Comprobante / imagen (opcional)
              </label>
              {payReceiptPreview ? (
                <div className="neu-inset-sm flex items-center justify-between gap-2 rounded-xl p-2">
                  <img
                    src={payReceiptPreview}
                    alt="Comprobante"
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <span className="truncate text-xs text-slate-600 dark:text-slate-300">
                    {payReceiptFile?.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPayReceiptFile(null);
                      setPayReceiptPreview(null);
                    }}
                    className="neu-btn rounded-full p-1 text-slate-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <label className="neu-btn flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePayReceiptSelect}
                    className="hidden"
                  />
                  <ImagePlus className="h-4 w-4" />
                  Adjuntar foto de comprobante
                </label>
              )}
            </div>

            {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={
                paying ||
                (!payingTarget.allowOverpayment &&
                  parseDecimal(payAmount) > payingTarget.totalDebtRemaining + 0.005)
              }
              className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {paying ? 'Registrando...' : 'Confirmar abono'}
            </button>
          </form>
        )}
      </ResponsiveModal>

      {activeTab === 'list' ? (
        <div className="space-y-4">
          {(() => {
            const allDebts = debtsRes?.data ?? [];
            const paidCount = allDebts.filter((d) => d.status === 'PAID').length;
            const filteredDebts = allDebts.filter((d) => {
              if (listFilter === 'PAID') return d.status === 'PAID';
              if (d.status === 'PAID') return false;
              if (listFilter === 'I_OWE') return d.direction === 'I_OWE';
              if (listFilter === 'OWED_TO_ME') return d.direction === 'OWED_TO_ME';
              return true;
            });

            return (
              <>
                <div className="neu-inset flex flex-wrap gap-1 rounded-2xl p-1 text-xs sm:inline-flex">
                  {(
                    [
                      { value: 'ALL', label: 'Todos' },
                      { value: 'I_OWE', label: 'Lo que debo' },
                      { value: 'OWED_TO_ME', label: 'Me deben' },
                      {
                        value: 'PAID',
                        label: paidCount > 0 ? `Pagados (${paidCount})` : 'Pagados',
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setListFilter(item.value)}
                      className={`flex-1 rounded-xl px-3 py-1.5 font-semibold whitespace-nowrap sm:flex-none ${
                        listFilter === item.value
                          ? 'neu-card-sm text-slate-900 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-5 lg:grid-cols-2">
                  {filteredDebts.length === 0 ? (
                    <p className="neu-inset col-span-full rounded-2xl p-8 text-center text-xs text-slate-500">
                      {listFilter === 'PAID'
                        ? 'Aún no tienes deudas ni préstamos pagados.'
                        : 'No hay préstamos ni deudas pendientes en esta vista.'}
                    </p>
                  ) : (
                    filteredDebts.map((debt) => (
                <div key={debt.id} className="neu-card min-w-0 space-y-4 rounded-3xl p-5">
                  <div className="space-y-3">
                    {/* Top row: badges + actions */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          className={`neu-inset-sm rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            debt.direction === 'I_OWE'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {debt.direction === 'I_OWE' ? 'Debo' : 'Me deben'}
                        </span>
                        <span className="neu-inset-sm rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {formatDebtStatus(debt.status)}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditDebt(debt)}
                          title="Editar deuda y agenda"
                          className="neu-btn rounded-xl p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDebtId(debt.id)}
                          title="Eliminar deuda"
                          className="neu-btn rounded-xl p-2 text-slate-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Main row: contact + amounts */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-slate-800 dark:text-white">
                          {debt.contact.name}
                        </h2>
                        {debt.notes && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{debt.notes}</p>
                        )}
                      </div>

                      <div className="tabular-nums shrink-0 text-right">
                        <p className="text-lg font-bold leading-tight text-slate-900 dark:text-white">
                          {formatMoney(debt.remainingAmount, debt.currency)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          de {formatMoney(debt.principalAmount, debt.currency)}
                        </p>
                      </div>
                    </div>

                    {(debt.creditBalance ?? 0) > 0 && (
                      <div>
                        <span className="tabular-nums inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          Saldo a favor: {formatMoney(debt.creditBalance ?? 0, debt.currency)}
                        </span>
                      </div>
                    )}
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
                          <span className="ml-2 text-[11px] text-slate-500">
                            {formatInstallmentStatus(inst.status)}
                          </span>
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
                                  debt.remainingAmount,
                                  Boolean(debt.allowOverpayment),
                                  debt.currency,
                                  debt.direction,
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
              </>
            );
          })()}
        </div>
      ) : (
        <>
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
                        {item.status === 'OVERDUE' || item.status === 'PARTIAL'
                          ? formatInstallmentStatus(item.status)
                          : item.scheduledDate}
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

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const parent = debtsRes?.data.find((d) => d.id === item.debtLoanId);
                        if (parent) openEditDebt(parent);
                      }}
                      title="Editar agenda"
                      className="neu-btn flex min-h-[44px] items-center justify-center rounded-2xl px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        openPayForm(
                          item.debtLoanId,
                          item.id,
                          item.remainingAmount,
                          item.debtRemainingAmount ?? item.remainingAmount,
                          Boolean(item.allowOverpayment),
                          item.currency,
                          item.direction,
                          `${item.contact.name} (${item.scheduledDate})`,
                        )
                      }
                      className="neu-btn-primary flex min-h-[44px] flex-1 items-center justify-center rounded-2xl text-xs font-semibold"
                    >
                      {item.direction === 'I_OWE' ? 'Registrar pago' : 'Registrar cobro'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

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
                          {formatInstallmentStatus(item.status)}
                        </span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                        {formatMoney(item.remainingAmount, item.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const parent = debtsRes?.data.find((d) => d.id === item.debtLoanId);
                              if (parent) openEditDebt(parent);
                            }}
                            title="Editar deuda y agenda"
                            className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              openPayForm(
                                item.debtLoanId,
                                item.id,
                                item.remainingAmount,
                                item.debtRemainingAmount ?? item.remainingAmount,
                                Boolean(item.allowOverpayment),
                                item.currency,
                                item.direction,
                                `${item.contact.name} (${item.scheduledDate})`,
                              )
                            }
                            className="neu-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                          >
                            {item.direction === 'I_OWE' ? 'Registrar pago' : 'Registrar cobro'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {/* Edit Debt & Schedule Modal */}
      <ResponsiveModal
        open={Boolean(editingDebt)}
        title="Editar deuda y agenda"
        subtitle={editingDebt?.contact.name}
        onClose={() => setEditingDebt(null)}
        maxWidthClass="md:max-w-lg"
      >
        <form onSubmit={handleUpdateDebt} className="space-y-4">
          <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setEditDirection('I_OWE')}
              className={`rounded-xl py-2 font-semibold transition ${
                editDirection === 'I_OWE'
                  ? 'neu-card-sm text-rose-600 dark:text-rose-400'
                  : 'text-slate-500'
              }`}
            >
              Yo debo
            </button>
            <button
              type="button"
              onClick={() => setEditDirection('OWED_TO_ME')}
              className={`rounded-xl py-2 font-semibold transition ${
                editDirection === 'OWED_TO_ME'
                  ? 'neu-card-sm text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              Me deben
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Contacto</label>
              <select
                required
                value={editContactId}
                onChange={(e) => setEditContactId(e.target.value)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Moneda</label>
              <select
                value={editCurrency}
                onChange={(e) => handleEditCurrencyChange(e.target.value as Currency)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                <option value="USD">USD ($)</option>
                <option value="VES">VES (Bs.)</option>
                <option value="USDT">USDT</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">
              Monto total ({editCurrency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={editTotalAmount}
              onChange={(e) => handleEditTotalChange(e.target.value)}
              className="neu-input tabular-nums h-11 w-full rounded-xl px-3.5 text-base font-bold"
            />
            {editConversionNote && (
              <p className="mt-1 text-[11px] text-sky-700 dark:text-sky-400">
                {editConversionNote}
              </p>
            )}
            {(() => {
              const totalPaidNow =
                Math.round(editInstallments.reduce((acc, r) => acc + r.paidAmount, 0) * 100) / 100;
              if (totalPaidNow <= 0) return null;
              const currentTotalNum = parseDecimal(editTotalAmount) || 0;
              const newRem = Math.max(Math.round((currentTotalNum - totalPaidNow) * 100) / 100, 0);
              return (
                <p className="tabular-nums mt-1 text-[11px] text-slate-500">
                  Ya abonado: <strong>{formatMoney(totalPaidNow, editCurrency)}</strong> · Nuevo
                  restante: <strong>{formatMoney(newRem, editCurrency)}</strong>
                </p>
              );
            })()}
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">Concepto / nota</label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Ej. Préstamo personal, cuota equipo..."
              className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-1 py-0.5 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={editAllowOverpayment}
              onChange={(e) => setEditAllowOverpayment(e.target.checked)}
              className="h-4 w-4 rounded accent-slate-800 dark:accent-slate-200"
            />
            <span>Permitir pagar de más y dejar saldo a favor</span>
          </label>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Agenda de cuotas ({editInstallments.length})
            </p>
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {editInstallments.map((inst, idx) => {
                const isFullyPaid =
                  inst.paidAmount > 0 && inst.paidAmount >= parseDecimal(inst.expectedAmount);
                return (
                  <div
                    key={inst.id}
                    className="neu-inset-sm grid grid-cols-12 items-center gap-2 rounded-2xl p-2.5 text-xs"
                  >
                    <div className="col-span-2 leading-tight">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        #{idx + 1}
                      </span>
                      {inst.paidAmount > 0 && (
                        <span className="tabular-nums block text-[10px] text-emerald-600 dark:text-emerald-400">
                          {isFullyPaid ? 'Pagada' : `Abon: ${formatNumberForInput(inst.paidAmount)}`}
                        </span>
                      )}
                    </div>
                    <input
                      type="date"
                      required
                      disabled={isFullyPaid}
                      value={inst.scheduledDate}
                      onChange={(e) =>
                        setEditInstallments((prev) =>
                          prev.map((row) =>
                            row.id === inst.id ? { ...row, scheduledDate: e.target.value } : row,
                          ),
                        )
                      }
                      className="neu-input col-span-5 h-9 rounded-xl px-2 text-xs disabled:opacity-50"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      disabled={isFullyPaid}
                      value={inst.expectedAmount}
                      onChange={(e) => {
                        const sanitized = sanitizeDecimalInput(e.target.value);
                        setEditInstallments((prev) => {
                          const next = prev.map((row) =>
                            row.id === inst.id ? { ...row, expectedAmount: sanitized } : row,
                          );
                          const nextSum = next.reduce(
                            (acc, row) => acc + (parseDecimal(row.expectedAmount) || 0),
                            0,
                          );
                          setEditTotalAmount(formatNumberForInput(Math.round(nextSum * 100) / 100));
                          return next;
                        });
                      }}
                      className="neu-input tabular-nums col-span-5 h-9 rounded-xl px-2.5 text-right text-xs font-semibold disabled:opacity-50"
                    />
                  </div>
                );
              })}
            </div>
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

      <ConfirmModal
        open={Boolean(deletingDebtId)}
        title="¿Eliminar préstamo o deuda?"
        message="Se eliminará este registro junto con sus cuotas programadas. Los movimientos ya registrados en tu historial se conservarán."
        confirmLabel="Sí, eliminar"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingDebtId(null)}
      />
    </div>
  );
}
