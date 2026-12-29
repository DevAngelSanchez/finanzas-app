import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw } from 'lucide-react';
import MobileSheet from '../components/MobileSheet';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { parseDecimal, sanitizeDecimalInput } from '../lib/number';
import { invalidateAfterRateChange, useRatesHistoryQuery } from '../lib/queries';
import type { Currency, RateSource } from '../types';

export default function RatesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: rates = [] } = useRatesHistoryQuery();
  const [syncing, setSyncing] = useState(false);
  const [mobileManualOpen, setMobileManualOpen] = useState(false);
  const [rateDate, setRateDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [baseCurrency, setBaseCurrency] = useState<Currency>('USD');
  const [source, setSource] = useState<RateSource>('MANUAL');
  const [rate, setRate] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const handleSync = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ synced: unknown[]; errors: string[] }>('/exchange-rates/sync', {
        method: 'POST',
      });
      await invalidateAfterRateChange(queryClient);
      setMessage(
        res.errors.length
          ? `Sincronizadas ${res.synced.length} tasas. Avisos: ${res.errors.join(' | ')}`
          : `Tasas BCV sincronizadas correctamente (${res.synced.length} actualizadas).`,
      );
      toast.success('Tasas BCV sincronizadas.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Error al sincronizar.');
      toast.error('Error al sincronizar tasas BCV.');
    } finally {
      setSyncing(false);
    }
  };

  const handleManual = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const parsedRate = parseDecimal(rate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setMessage('Ingresa una tasa válida mayor a 0.');
      return;
    }
    await apiRequest('/exchange-rates', {
      method: 'POST',
      body: JSON.stringify({
        rateDate,
        baseCurrency,
        targetCurrency: 'VES',
        rate: parsedRate,
        source,
      }),
    });
    setRate('');
    setMobileManualOpen(false);
    await invalidateAfterRateChange(queryClient);
    setMessage('Tasa guardada correctamente.');
    toast.success('Tasa guardada correctamente.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">
            Tasas de Cambio (BCV y Manual)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Histórico diario usado para anclar el equivalente USD / Bs. en cada transacción.
          </p>
        </div>

        <div className="flex w-full gap-2.5 md:w-auto">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="neu-btn-primary inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-60 md:h-auto md:flex-none md:rounded-xl md:py-2"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar BCV'}
          </button>

          <button
            type="button"
            onClick={() => setMobileManualOpen(true)}
            className="neu-btn inline-flex h-11 items-center gap-1 rounded-2xl px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 md:hidden"
          >
            <Plus className="h-4 w-4" />
            Manual
          </button>
        </div>
      </div>

      {message && (
        <div className="neu-inset-sm rounded-2xl px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200">
          {message}
        </div>
      )}

      {/* Desktop Form */}
      <form
        onSubmit={handleManual}
        className="neu-card hidden gap-3 rounded-3xl p-5 md:grid lg:grid-cols-5"
      >
        <input
          type="date"
          required
          value={rateDate}
          onChange={(e) => setRateDate(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />
        <select
          value={baseCurrency}
          onChange={(e) => setBaseCurrency(e.target.value as Currency)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="USD">USD → VES</option>
          <option value="EUR">EUR → VES</option>
          <option value="USDT">USDT → VES</option>
        </select>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as RateSource)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="MANUAL">Manual</option>
          <option value="BCV_USD">BCV USD</option>
          <option value="BCV_EUR">BCV EUR</option>
          <option value="USDT_REF">Ref. USDT</option>
        </select>
        <input
          type="text"
          inputMode="decimal"
          required
          value={rate}
          onChange={(e) => setRate(sanitizeDecimalInput(e.target.value))}
          placeholder="Tasa en Bs. (ej. 36,50)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />
        <button
          type="submit"
          className="neu-btn inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-slate-800 dark:text-white"
        >
          <Plus className="h-4 w-4" />
          Guardar tasa
        </button>
      </form>

      {/* Mobile Bottom Sheet Form */}
      <MobileSheet
        open={mobileManualOpen}
        title="Registrar tasa manual"
        subtitle="Útil para tasas personalizadas o fechas históricas"
        onClose={() => setMobileManualOpen(false)}
      >
        <form onSubmit={handleManual} className="space-y-3.5">
          <input
            type="date"
            required
            value={rateDate}
            onChange={(e) => setRateDate(e.target.value)}
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value as Currency)}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="USD">USD → VES</option>
              <option value="EUR">EUR → VES</option>
              <option value="USDT">USDT → VES</option>
            </select>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as RateSource)}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="MANUAL">Manual</option>
              <option value="BCV_USD">BCV USD</option>
              <option value="BCV_EUR">BCV EUR</option>
              <option value="USDT_REF">Ref. USDT</option>
            </select>
          </div>
          <input
            type="text"
            inputMode="decimal"
            required
            value={rate}
            onChange={(e) => setRate(sanitizeDecimalInput(e.target.value))}
            placeholder="Tasa en Bs. (ej. 36,50)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          <button
            type="submit"
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            Guardar tasa
          </button>
        </form>
      </MobileSheet>

      {/* Mobile Rates List */}
      <div className="space-y-3 md:hidden">
        {rates.length === 0 ? (
          <p className="neu-inset rounded-2xl p-6 text-center text-xs text-slate-500">
            No hay tasas registradas todavía.
          </p>
        ) : (
          rates.map((r) => (
            <div
              key={r.id}
              className="neu-card-sm flex items-center justify-between rounded-2xl px-4 py-3.5"
            >
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-white">
                  {r.baseCurrency} / {r.targetCurrency}
                </p>
                <p className="text-xs text-slate-500">
                  {r.rateDate} · {r.source}
                </p>
              </div>
              <p className="tabular-nums text-base font-bold text-slate-900 dark:text-white">
                Bs. {r.rate.toFixed(4)}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Desktop Rates Table */}
      <div className="neu-card hidden overflow-x-auto rounded-3xl p-2 md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b neu-divider text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Par</th>
              <th className="px-4 py-3">Fuente</th>
              <th className="px-4 py-3 text-right">Tasa (Bs.)</th>
            </tr>
          </thead>
          <tbody className="divide-y neu-divider">
            {rates.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">
                  No hay tasas registradas todavía. Presiona "Sincronizar BCV Hoy".
                </td>
              </tr>
            ) : (
              rates.map((r) => (
                <tr key={r.id} className="hover:bg-slate-400/5">
                  <td className="tabular-nums px-4 py-3 text-slate-600 dark:text-slate-300">
                    {r.rateDate}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                    {r.baseCurrency} / {r.targetCurrency}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{r.source}</td>
                  <td className="tabular-nums px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                    {r.rate.toFixed(4)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
