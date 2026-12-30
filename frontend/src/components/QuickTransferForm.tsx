import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownUp, ArrowLeftRight, ChevronDown, ChevronUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { estimateConversion, formatMoney } from '../lib/currency';
import { formatNumberForInput, parseDecimal, sanitizeDecimalInput } from '../lib/number';
import type { Account, LatestRates } from '../types';

type FeeMode = 'none' | 'pago_movil' | 'percent' | 'fixed';

interface QuickTransferFormProps {
  accounts: Account[];
  rates: LatestRates | null;
  defaultFromAccountId?: string;
  onSuccess: (info: { feeAmount: number; currency: string }) => Promise<void> | void;
}

export default function QuickTransferForm({
  accounts,
  rates,
  defaultFromAccountId,
  onSuccess,
}: QuickTransferFormProps) {
  const [fromAccountId, setFromAccountId] = useState(
    () => defaultFromAccountId || accounts[0]?.id || '',
  );
  const [toAccountId, setToAccountId] = useState(
    () => accounts.find((a) => a.id !== (defaultFromAccountId || accounts[0]?.id))?.id || '',
  );
  const [amount, setAmount] = useState('');
  const [destinationAmount, setDestinationAmount] = useState('');
  const [destManuallyEdited, setDestManuallyEdited] = useState(false);

  const [feeMode, setFeeMode] = useState<FeeMode>('none');
  const [customFeePercent, setCustomFeePercent] = useState('0,3');
  const [fixedFeeAmount, setFixedFeeAmount] = useState('');

  const [showMore, setShowMore] = useState(false);
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromAccountId) ?? null;
  const toAccount = accounts.find((a) => a.id === toAccountId) ?? null;
  const isCrossCurrency = Boolean(
    fromAccount && toAccount && fromAccount.currency !== toAccount.currency,
  );

  // Auto-select 0.3% Pago Móvil fee when transferring VES between two different Venezuelan banks
  useEffect(() => {
    if (!fromAccount || !toAccount) return;
    if (
      fromAccount.currency === 'VES' &&
      toAccount.currency === 'VES' &&
      fromAccount.type === 'BANK' &&
      toAccount.type === 'BANK' &&
      fromAccount.bankCode &&
      toAccount.bankCode &&
      fromAccount.bankCode !== toAccount.bankCode
    ) {
      setFeeMode('pago_movil');
    } else if (feeMode === 'pago_movil') {
      setFeeMode('none');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromAccountId, toAccountId]);

  const parsedAmount = parseDecimal(amount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;

  // Auto-suggest destination amount when cross-currency and not manually edited
  useEffect(() => {
    if (!isCrossCurrency || !fromAccount || !toAccount || destManuallyEdited) return;
    if (validAmount <= 0) {
      setDestinationAmount('');
      return;
    }

    const est = estimateConversion(validAmount, fromAccount.currency, rates);
    if (!est) return;

    let suggested = est.usd;
    if (toAccount.currency === 'VES') {
      suggested = est.ves;
    } else if (toAccount.currency === 'EUR' && rates?.bcvEur?.rate) {
      suggested = Math.round((est.ves / rates.bcvEur.rate) * 100) / 100;
    }

    setDestinationAmount(formatNumberForInput(suggested));
  }, [isCrossCurrency, fromAccount, toAccount, validAmount, rates, destManuallyEdited]);

  const computedFee = useMemo(() => {
    if (validAmount <= 0) return 0;
    if (feeMode === 'pago_movil') {
      return Math.round(validAmount * 0.003 * 100) / 100;
    }
    if (feeMode === 'percent') {
      const pct = parseDecimal(customFeePercent);
      if (!Number.isFinite(pct) || pct <= 0) return 0;
      return Math.round(validAmount * (pct / 100) * 100) / 100;
    }
    if (feeMode === 'fixed') {
      const fix = parseDecimal(fixedFeeAmount);
      return Number.isFinite(fix) && fix > 0 ? Math.round(fix * 100) / 100 : 0;
    }
    return 0;
  }, [validAmount, feeMode, customFeePercent, fixedFeeAmount]);

  const parsedDestAmount = parseDecimal(destinationAmount);
  const effectiveRate =
    isCrossCurrency &&
    validAmount > 0 &&
    Number.isFinite(parsedDestAmount) &&
    parsedDestAmount > 0
      ? fromAccount?.currency === 'VES'
        ? validAmount / parsedDestAmount
        : parsedDestAmount / validAmount
      : null;

  const handleSwapAccounts = () => {
    setFromAccountId(toAccountId);
    setToAccountId(fromAccountId);
    setDestManuallyEdited(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fromAccountId || !toAccountId) {
      setError('Selecciona la cuenta origen y la cuenta destino.');
      return;
    }
    if (fromAccountId === toAccountId) {
      setError('La cuenta origen y destino deben ser diferentes.');
      return;
    }
    if (validAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0.');
      return;
    }
    if (isCrossCurrency && (!Number.isFinite(parsedDestAmount) || parsedDestAmount <= 0)) {
      setError('Ingresa el monto recibido en la cuenta destino.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/transactions/transfer', {
        method: 'POST',
        body: JSON.stringify({
          fromAccountId,
          toAccountId,
          amount: validAmount,
          destinationAmount: isCrossCurrency ? parsedDestAmount : undefined,
          feeAmount: computedFee > 0 ? computedFee : undefined,
          transactionDate: `${transactionDate}T12:00:00.000Z`,
          description: description.trim() || undefined,
          reference: reference.trim() || undefined,
        }),
      });
      setAmount('');
      setDestinationAmount('');
      setDestManuallyEdited(false);
      setReference('');
      setDescription('');
      await onSuccess({
        feeAmount: computedFee,
        currency: fromAccount?.currency ?? 'USD',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la transferencia.');
    } finally {
      setSubmitting(false);
    }
  };

  if (accounts.length < 2) {
    return (
      <div className="neu-inset rounded-2xl p-6 text-center text-xs text-slate-500">
        Necesitas al menos 2 cuentas activas para realizar transferencias o cambios entre cuentas
        propias.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* From -> To Accounts */}
      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Sale de</label>
          <select
            required
            value={fromAccountId}
            onChange={(e) => {
              setFromAccountId(e.target.value);
              setDestManuallyEdited(false);
            }}
            className="neu-input h-11 w-full rounded-xl px-3 text-sm"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
                {(a.currentBalance ?? a.initialBalance) > 0
                  ? ` · ${formatMoney(a.currentBalance ?? a.initialBalance, a.currency)}`
                  : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleSwapAccounts}
            aria-label="Intercambiar cuentas"
            className="neu-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            Invertir
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Entra en</label>
          <select
            required
            value={toAccountId}
            onChange={(e) => {
              setToAccountId(e.target.value);
              setDestManuallyEdited(false);
            }}
            className="neu-input h-11 w-full rounded-xl px-3 text-sm"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
                {(a.currentBalance ?? a.initialBalance) > 0
                  ? ` · ${formatMoney(a.currentBalance ?? a.initialBalance, a.currency)}`
                  : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Hero Amount Out */}
      <div className="neu-inset space-y-2 rounded-2xl p-4">
        <label className="block text-[11px] font-medium text-slate-500">
          Monto a transferir ({fromAccount?.currency ?? 'USD'})
        </label>
        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold text-slate-400">
            {fromAccount?.currency === 'VES'
              ? 'Bs.'
              : fromAccount?.currency === 'EUR'
                ? '€'
                : '$'}
          </span>
          <input
            type="text"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(sanitizeDecimalInput(e.target.value))}
            placeholder="0,00"
            className="tabular-nums w-full bg-transparent text-3xl font-bold text-slate-900 outline-none dark:text-white"
          />
        </div>
      </div>

      {/* Cross-currency Destination Amount */}
      {isCrossCurrency && toAccount && (
        <div className="neu-inset-sm space-y-2 rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Monto recibido en {toAccount.name} ({toAccount.currency})
            </span>
            {effectiveRate && (
              <span className="tabular-nums text-[11px] text-slate-500">
                Tasa: {effectiveRate.toFixed(2)}
              </span>
            )}
          </div>
          <input
            type="text"
            inputMode="decimal"
            required
            value={destinationAmount}
            onChange={(e) => {
              setDestManuallyEdited(true);
              setDestinationAmount(sanitizeDecimalInput(e.target.value));
            }}
            placeholder="Monto real recibido"
            className="neu-input tabular-nums h-11 w-full rounded-xl px-3.5 text-base font-semibold"
          />
        </div>
      )}

      {/* Bank Fee Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-slate-500">Comisión bancaria</label>
          {computedFee > 0 && fromAccount && (
            <span className="tabular-nums text-xs font-bold text-rose-600 dark:text-rose-400">
              +{formatMoney(computedFee, fromAccount.currency)} (gasto)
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
              className={`min-h-[38px] rounded-xl px-2 text-xs font-semibold transition ${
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
            className="neu-input h-10 w-full rounded-xl px-3 text-sm"
          />
        )}

        {feeMode === 'fixed' && (
          <input
            type="text"
            inputMode="decimal"
            value={fixedFeeAmount}
            onChange={(e) => setFixedFeeAmount(sanitizeDecimalInput(e.target.value))}
            placeholder={`Comisión fija en ${fromAccount?.currency ?? 'Bs.'}`}
            className="neu-input h-10 w-full rounded-xl px-3 text-sm"
          />
        )}
      </div>

      {/* Live Summary */}
      {validAmount > 0 && fromAccount && toAccount && (
        <div className="neu-inset-sm tabular-nums space-y-1 rounded-2xl p-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex justify-between">
            <span>Sale de {fromAccount.name}:</span>
            <strong className="text-rose-600 dark:text-rose-400">
              -{formatMoney(validAmount + computedFee, fromAccount.currency)}
            </strong>
          </div>
          <div className="flex justify-between">
            <span>Entra en {toAccount.name}:</span>
            <strong className="text-emerald-700 dark:text-emerald-400">
              +
              {formatMoney(
                isCrossCurrency && Number.isFinite(parsedDestAmount) ? parsedDestAmount : validAmount,
                toAccount.currency,
              )}
            </strong>
          </div>
          {computedFee > 0 && (
            <p className="pt-0.5 text-[11px] text-slate-500">
              La comisión de {formatMoney(computedFee, fromAccount.currency)} se registrará como
              gasto en la categoría Comisiones.
            </p>
          )}
        </div>
      )}

      {/* Optional Details */}
      <div>
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
        >
          {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          Fecha, referencia y nota
        </button>

        {showMore && (
          <div className="mt-2.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="neu-input h-10 rounded-xl px-2.5 text-xs"
              />
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Referencia (opcional)"
                className="neu-input h-10 rounded-xl px-3 text-xs"
              />
            </div>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nota (ej. Pago móvil propio)"
              className="neu-input h-10 w-full rounded-xl px-3 text-xs"
            />
          </div>
        )}
      </div>

      {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold disabled:opacity-60"
      >
        <ArrowLeftRight className="h-4 w-4" />
        {submitting ? 'Transfiriendo...' : 'Confirmar transferencia'}
      </button>
    </form>
  );
}
