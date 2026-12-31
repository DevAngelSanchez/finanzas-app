import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { parseDecimal, sanitizeDecimalInput } from '../lib/number';
import type { Contact, Currency, DebtDirection } from '../types';

const CURRENCIES: Currency[] = ['USD', 'VES', 'USDT', 'EUR'];
const INSTALLMENT_PRESETS = [
  { label: 'Pago único', count: 1 },
  { label: '2 cuotas', count: 2 },
  { label: '3 cuotas', count: 3 },
  { label: '6 cuotas', count: 6 },
];

interface QuickDebtFormProps {
  contacts: Contact[];
  onSuccess: () => Promise<void> | void;
  autoFocusAmount?: boolean;
}

export default function QuickDebtForm({
  contacts,
  onSuccess,
  autoFocusAmount = false,
}: QuickDebtFormProps) {
  const [direction, setDirection] = useState<DebtDirection>('I_OWE');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [contactId, setContactId] = useState('');
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [notes, setNotes] = useState('');
  const [allowOverpayment, setAllowOverpayment] = useState(false);

  // Progressive disclosure
  const [showMore, setShowMore] = useState(false);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [frequency, setFrequency] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'>('MONTHLY');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const freqLabel =
    frequency === 'MONTHLY' ? 'Mensual' : frequency === 'BIWEEKLY' ? 'Quincenal' : 'Semanal';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmount = parseDecimal(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0.');
      return;
    }
    if (!contactId) {
      setError('Selecciona un contacto.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/debts', {
        method: 'POST',
        body: JSON.stringify({
          contactId,
          direction,
          principalAmount: parsedAmount,
          currency,
          startDate,
          dueDate: dueDate || undefined,
          installmentsCount,
          frequency,
          allowOverpayment,
          notes: notes.trim() || undefined,
        }),
      });
      setAmount('');
      setNotes('');
      setAllowOverpayment(false);
      setInstallmentsCount(1);
      setDueDate('');
      setShowMore(false);
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el préstamo/deuda.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Direction toggle */}
      <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-xs sm:max-w-xs">
        <button
          type="button"
          onClick={() => setDirection('I_OWE')}
          className={`rounded-xl py-2 font-semibold ${
            direction === 'I_OWE'
              ? 'neu-card-sm text-rose-600 dark:text-rose-400'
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
              ? 'neu-card-sm text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500'
          }`}
        >
          Me deben
        </button>
      </div>

      {/* Hero Amount + Currency */}
      <div className="space-y-3">
        <div className="neu-inset flex flex-col items-center rounded-2xl px-4 py-3.5">
          <div className="flex w-full items-center justify-center gap-2">
            <span className="text-xl font-bold text-slate-400">
              {currency === 'USD'
                ? '$'
                : currency === 'VES'
                  ? 'Bs.'
                  : currency === 'EUR'
                    ? '€'
                    : 'USDT'}
            </span>
            <input
              type="text"
              inputMode="decimal"
              required
              autoFocus={autoFocusAmount}
              value={amount}
              onChange={(e) => setAmount(sanitizeDecimalInput(e.target.value))}
              placeholder="0,00"
              aria-label="Monto total de la deuda"
              className="tabular-nums w-40 bg-transparent text-center text-3xl font-bold text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {CURRENCIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCurrency(c)}
              className={`min-h-[38px] rounded-xl text-xs font-bold ${
                currency === c
                  ? 'neu-inset text-slate-900 dark:text-white'
                  : 'neu-btn text-slate-500 dark:text-slate-400'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Contact selector */}
      <select
        required
        value={contactId}
        onChange={(e) => setContactId(e.target.value)}
        className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
      >
        <option value="">¿Con quién? (seleccionar contacto)...</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {/* 1-Tap Installment Presets */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-slate-500">Plan de pagos</p>
        <div className="grid grid-cols-4 gap-2">
          {INSTALLMENT_PRESETS.map((preset) => (
            <button
              key={preset.count}
              type="button"
              onClick={() => setInstallmentsCount(preset.count)}
              className={`min-h-[38px] rounded-xl px-2 text-xs font-semibold ${
                installmentsCount === preset.count
                  ? 'neu-inset text-slate-900 dark:text-white'
                  : 'neu-btn text-slate-600 dark:text-slate-300'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Optional Note */}
      <input
        type="text"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Concepto breve (ej. Préstamo teléfono)..."
        className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
      />

      {/* Optional allow overpayment / credit balance */}
      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-1 py-0.5 text-xs text-slate-600 dark:text-slate-300">
        <input
          type="checkbox"
          checked={allowOverpayment}
          onChange={(e) => setAllowOverpayment(e.target.checked)}
          className="h-4 w-4 rounded accent-slate-800 dark:accent-slate-200"
        />
        <span>Permitir pagar de más y dejar saldo a favor (opcional)</span>
      </label>

      {/* Collapsible Advanced Schedule Details */}
      <div>
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <span className="truncate">
            Agenda:{' '}
            <strong className="font-semibold">
              {installmentsCount === 1
                ? dueDate
                  ? `Vence ${dueDate}`
                  : 'En 1 mes'
                : `${installmentsCount} cuotas · ${freqLabel}`}
            </strong>
          </span>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1">
            {showMore ? 'Ocultar' : 'Personalizar'}
            {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {showMore && (
          <div className="neu-inset-sm mt-2 grid grid-cols-1 gap-2.5 rounded-2xl p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Fecha inicio</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Vencimiento</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Cuotas exactas</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="60"
                value={installmentsCount}
                onChange={(e) => setInstallmentsCount(Math.max(1, Number(e.target.value) || 1))}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY')}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="MONTHLY">Mensual</option>
                <option value="BIWEEKLY">Quincenal</option>
                <option value="WEEKLY">Semanal</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="neu-inset-sm rounded-xl px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-bold disabled:opacity-60"
      >
        <Plus className="h-4 w-4" />
        {saving ? 'Agendando...' : direction === 'I_OWE' ? 'Guardar Deuda' : 'Guardar Préstamo'}
      </button>
    </form>
  );
}
