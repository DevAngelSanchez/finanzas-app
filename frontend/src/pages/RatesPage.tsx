import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Currency, ExchangeRate, RateSource } from '../types';

export default function RatesPage() {
  const [rates, setRates] = useState<ExchangeRate[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [mobileManualOpen, setMobileManualOpen] = useState(false);
  const [rateDate, setRateDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [baseCurrency, setBaseCurrency] = useState<Currency>('USD');
  const [source, setSource] = useState<RateSource>('MANUAL');
  const [rate, setRate] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const loadRates = async () => {
    const data = await apiRequest<ExchangeRate[]>('/exchange-rates?limit=50');
    setRates(data);
  };

  useEffect(() => {
    void loadRates();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ synced: unknown[]; errors: string[] }>('/exchange-rates/sync', {
        method: 'POST',
      });
      await loadRates();
      setMessage(
        res.errors.length
          ? `Sincronizadas ${res.synced.length} tasas. Avisos: ${res.errors.join(' | ')}`
          : `Tasas BCV sincronizadas correctamente (${res.synced.length} actualizadas).`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Error al sincronizar.');
    } finally {
      setSyncing(false);
    }
  };

  const handleManual = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    await apiRequest('/exchange-rates', {
      method: 'POST',
      body: JSON.stringify({
        rateDate,
        baseCurrency,
        targetCurrency: 'VES',
        rate: Number(rate),
        source,
      }),
    });
    setRate('');
    setMobileManualOpen(false);
    await loadRates();
    setMessage('Tasa guardada correctamente.');
  };

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-xl font-semibold text-stone-900 dark:text-white">
            Tasas de Cambio (BCV y Manual)
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Histórico diario usado para anclar el equivalente USD / Bs. en cada transacción.
          </p>
        </div>

        <div className="flex w-full gap-2 md:w-auto">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 text-sm font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white md:h-auto md:flex-none md:rounded-lg md:py-2"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar BCV'}
          </button>

          <button
            type="button"
            onClick={() => setMobileManualOpen((v) => !v)}
            className="inline-flex h-11 items-center gap-1 rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-medium text-stone-800 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 md:hidden"
          >
            <Plus className="h-4 w-4" />
            Manual
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200">
          {message}
        </div>
      )}

      <form
        onSubmit={handleManual}
        className={`${
          mobileManualOpen ? 'grid' : 'hidden md:grid'
        } gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 sm:grid-cols-2 md:rounded-xl lg:grid-cols-5`}
      >
        <input
          type="date"
          required
          value={rateDate}
          onChange={(e) => setRateDate(e.target.value)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />
        <select
          value={baseCurrency}
          onChange={(e) => setBaseCurrency(e.target.value as Currency)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="USD">USD → VES</option>
          <option value="EUR">EUR → VES</option>
          <option value="USDT">USDT → VES</option>
        </select>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as RateSource)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="MANUAL">Manual</option>
          <option value="BCV_USD">BCV USD</option>
          <option value="BCV_EUR">BCV EUR</option>
          <option value="USDT_REF">Ref. USDT</option>
        </select>
        <input
          type="number"
          inputMode="decimal"
          step="0.0001"
          min="0.0001"
          required
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          placeholder="Tasa en Bs."
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />
        <button
          type="submit"
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-100 px-4 text-sm font-medium text-stone-900 hover:bg-stone-200 dark:border-stone-700 dark:bg-stone-800 dark:text-white dark:hover:bg-stone-700 md:h-auto md:rounded-lg md:py-2"
        >
          <Plus className="h-4 w-4" />
          Guardar tasa
        </button>
      </form>

      {/* Mobile Rates List */}
      <div className="space-y-2 md:hidden">
        {rates.length === 0 ? (
          <p className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/50">
            No hay tasas registradas todavía.
          </p>
        ) : (
          rates.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60"
            >
              <div>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  {r.baseCurrency} / {r.targetCurrency}
                </p>
                <p className="text-xs text-stone-500">
                  {r.rateDate} · {r.source}
                </p>
              </div>
              <p className="tabular-nums text-base font-semibold text-stone-900 dark:text-white">
                Bs. {r.rate.toFixed(4)}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Desktop Rates Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900/50 md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Par</th>
              <th className="px-4 py-3">Fuente</th>
              <th className="px-4 py-3 text-right">Tasa (Bs.)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
            {rates.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-stone-500">
                  No hay tasas registradas todavía. Presiona "Sincronizar BCV Hoy".
                </td>
              </tr>
            ) : (
              rates.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/80">
                  <td className="tabular-nums px-4 py-3 text-stone-600 dark:text-stone-300">
                    {r.rateDate}
                  </td>
                  <td className="px-4 py-3 font-medium text-stone-900 dark:text-white">
                    {r.baseCurrency} / {r.targetCurrency}
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-500">{r.source}</td>
                  <td className="tabular-nums px-4 py-3 text-right font-medium text-stone-900 dark:text-stone-100">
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
