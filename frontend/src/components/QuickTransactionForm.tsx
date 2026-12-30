import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { estimateConversion, formatMoney } from '../lib/currency';
import { parseDecimal, sanitizeDecimalInput } from '../lib/number';
import type {
  Account,
  Category,
  Contact,
  Currency,
  LatestRates,
  TransactionType,
} from '../types';
import CategoryMultiSelect from './CategoryMultiSelect';

const CURRENCIES: Currency[] = ['USD', 'VES', 'USDT', 'EUR'];
type FeeMode = 'none' | 'pago_movil' | 'percent' | 'fixed';

interface QuickTransactionFormProps {
  accounts: Account[];
  categories: Category[];
  contacts: Contact[];
  rates: LatestRates | null;
  onSuccess: () => Promise<void> | void;
  autoFocusAmount?: boolean;
}

export default function QuickTransactionForm({
  accounts,
  categories,
  contacts,
  rates,
  onSuccess,
  autoFocusAmount = false,
}: QuickTransactionFormProps) {
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  // Bank fee (optional for expenses)
  const [feeMode, setFeeMode] = useState<FeeMode>('none');
  const [customFeePercent, setCustomFeePercent] = useState('0,3');
  const [fixedFeeAmount, setFixedFeeAmount] = useState('');

  // Progressive disclosure (optional details)
  const [showMore, setShowMore] = useState(false);
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');
  const [accountManuallyPicked, setAccountManuallyPicked] = useState(false);
  const [contactId, setContactId] = useState('');
  const [manualRate, setManualRate] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Smart default: auto-match account by selected currency unless user explicitly picked one
  useEffect(() => {
    if (accountManuallyPicked || accounts.length === 0) return;
    const match = accounts.find((a) => a.currency === currency);
    setAccountId(match?.id ?? '');
  }, [currency, accounts, accountManuallyPicked]);

  const numericAmount = parseDecimal(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
  const numericManualRate = manualRate ? parseDecimal(manualRate) : undefined;

  const computedFee = useMemo(() => {
    if (type !== 'EXPENSE' || validAmount <= 0) return 0;
    if (feeMode === 'pago_movil') return Math.round(validAmount * 0.003 * 100) / 100;
    if (feeMode === 'percent') {
      const pct = parseDecimal(customFeePercent);
      return Number.isFinite(pct) && pct > 0 ? Math.round(validAmount * (pct / 100) * 100) / 100 : 0;
    }
    if (feeMode === 'fixed') {
      const fix = parseDecimal(fixedFeeAmount);
      return Number.isFinite(fix) && fix > 0 ? Math.round(fix * 100) / 100 : 0;
    }
    return 0;
  }, [type, validAmount, feeMode, customFeePercent, fixedFeeAmount]);

  const preview = estimateConversion(
    numericAmount,
    currency,
    rates,
    numericManualRate && Number.isFinite(numericManualRate) ? numericManualRate : undefined,
  );

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const selectedContact = contacts.find((c) => c.id === contactId);
  const todayStr = new Date().toISOString().slice(0, 10);

  const summaryBits = [
    transactionDate === todayStr ? 'Hoy' : transactionDate,
    selectedAccount ? selectedAccount.name : 'Sin cuenta',
    ...(selectedContact ? [selectedContact.name] : []),
    ...(manualRate ? [`Tasa ${manualRate}`] : []),
  ];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmount = parseDecimal(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0.');
      return;
    }
    const parsedManualRate = manualRate ? parseDecimal(manualRate) : undefined;
    if (manualRate && (!Number.isFinite(parsedManualRate) || (parsedManualRate ?? 0) <= 0)) {
      setError('La tasa manual debe ser un número positivo.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type,
          originalAmount: parsedAmount,
          originalCurrency: currency,
          transactionDate: `${transactionDate}T12:00:00.000Z`,
          description: description.trim() || undefined,
          accountId: accountId || undefined,
          categoryId: categoryIds[0] || undefined,
          categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
          contactId: contactId || undefined,
          manualRate: parsedManualRate,
          feeAmount: computedFee > 0 ? computedFee : undefined,
        }),
      });
      setAmount('');
      setDescription('');
      setManualRate('');
      setCategoryIds([]);
      setContactId('');
      setFeeMode('none');
      setFixedFeeAmount('');
      setShowMore(false);
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Step 1: Expense / Income toggle */}
      <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-xs sm:max-w-xs">
        <button
          type="button"
          onClick={() => {
            setType('EXPENSE');
            setCategoryIds([]);
          }}
          className={`rounded-xl py-2 font-semibold ${
            type === 'EXPENSE'
              ? 'neu-card-sm text-rose-600 dark:text-rose-400'
              : 'text-slate-500'
          }`}
        >
          Gasto
        </button>
        <button
          type="button"
          onClick={() => {
            setType('INCOME');
            setCategoryIds([]);
            setFeeMode('none');
          }}
          className={`rounded-xl py-2 font-semibold ${
            type === 'INCOME'
              ? 'neu-card-sm text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500'
          }`}
        >
          Ingreso
        </button>
      </div>

      {/* Step 2: Hero Amount + Currency Pills */}
      <div className="space-y-3">
        <div className="neu-inset flex flex-col items-center rounded-2xl px-4 py-4">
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
              aria-label="Monto del movimiento"
              className="tabular-nums w-40 bg-transparent text-center text-3xl font-bold text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
          </div>

          <p className="tabular-nums mt-1.5 min-h-[16px] text-xs text-slate-500 dark:text-slate-400">
            {preview
              ? currency === 'VES'
                ? `≈ ${formatMoney(preview.usd, 'USD')} · Tasa ${preview.rateUsed.toFixed(2)}`
                : `≈ ${formatMoney(preview.ves, 'VES')} · Tasa ${preview.rateUsed.toFixed(2)}`
              : 'Ingresa el monto y se anclará a la tasa BCV'}
          </p>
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

      {/* Step 3: Multi-Category Chips + Quick Create */}
      <CategoryMultiSelect
        categories={categories}
        type={type === 'INCOME' ? 'INCOME' : 'EXPENSE'}
        selectedIds={categoryIds}
        onChange={setCategoryIds}
      />

      {/* Step 4: Optional Concept */}
      <input
        type="text"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Nota rápida (ej. Café, Supermercado, Pago Móvil)..."
        className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
      />

      {/* Optional Bank Fee Presets (only for Expense) */}
      {type === 'EXPENSE' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Comisión bancaria</span>
            {computedFee > 0 && (
              <span className="tabular-nums text-[11px] font-bold text-rose-600 dark:text-rose-400">
                +{formatMoney(computedFee, currency)} (Comisiones)
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'none' as const, label: '0%' },
              { id: 'pago_movil' as const, label: '0,3% PM' },
              { id: 'percent' as const, label: 'Otro %' },
              { id: 'fixed' as const, label: 'Fijo' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFeeMode(opt.id)}
                className={`min-h-[34px] rounded-xl px-2 text-[11px] font-semibold transition ${
                  feeMode === opt.id
                    ? 'neu-inset text-slate-900 dark:text-white'
                    : 'neu-btn text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {feeMode === 'percent' && (
            <input
              type="text"
              inputMode="decimal"
              value={customFeePercent}
              onChange={(e) => setCustomFeePercent(sanitizeDecimalInput(e.target.value))}
              placeholder="Porcentaje (ej. 0,5)"
              className="neu-input h-9 w-full rounded-xl px-3 text-xs"
            />
          )}
          {feeMode === 'fixed' && (
            <input
              type="text"
              inputMode="decimal"
              value={fixedFeeAmount}
              onChange={(e) => setFixedFeeAmount(sanitizeDecimalInput(e.target.value))}
              placeholder={`Comisión fija en ${currency}`}
              className="neu-input h-9 w-full rounded-xl px-3 text-xs"
            />
          )}
        </div>
      )}

      {/* Step 5: Progressive Disclosure for Advanced Fields */}
      <div>
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <span className="truncate">
            Detalles: <strong className="font-semibold">{summaryBits.join(' · ')}</strong>
          </span>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1">
            {showMore ? 'Ocultar' : 'Cambiar'}
            {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {showMore && (
          <div className="neu-inset-sm mt-2 grid grid-cols-1 gap-2.5 rounded-2xl p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Fecha</label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Cuenta</label>
              <select
                value={accountId}
                onChange={(e) => {
                  setAccountManuallyPicked(true);
                  setAccountId(e.target.value);
                }}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="">Sin cuenta</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Contacto / Empresa</label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="">Sin contacto</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-500">Tasa manual (opcional)</label>
              <input
                type="text"
                inputMode="decimal"
                value={manualRate}
                onChange={(e) => setManualRate(sanitizeDecimalInput(e.target.value))}
                placeholder="Usar BCV automática"
                className="neu-input h-10 w-full rounded-xl px-3 text-sm"
              />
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
        className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center rounded-2xl text-sm font-bold disabled:opacity-60"
      >
        {saving
          ? 'Guardando...'
          : type === 'INCOME'
            ? 'Guardar Ingreso'
            : 'Guardar Gasto'}
      </button>
    </form>
  );
}
