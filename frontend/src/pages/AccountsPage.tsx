import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Account, AccountType, Currency } from '../types';

const typeLabels: Record<AccountType, string> = {
  CASH: 'Efectivo',
  BANK: 'Banco / Pago Móvil',
  WALLET: 'Billetera Digital',
  CARD: 'Tarjeta',
};

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [initialBalance, setInitialBalance] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAccounts = async () => {
    const data = await apiRequest<Account[]>('/accounts');
    setAccounts(data);
  };

  useEffect(() => {
    void loadAccounts();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          currency,
          initialBalance: Number(initialBalance) || 0,
        }),
      });
      setName('');
      setInitialBalance('0');
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/accounts/${id}`, { method: 'DELETE' });
    await loadAccounts();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-stone-900 dark:text-white">Cuentas y Billeteras</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Registra dónde guardas y mueves tu dinero (Efectivo USD, Pago Móvil Bs., Binance, Tarjetas).
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 sm:grid-cols-2 lg:grid-cols-6"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre (ej. Mercantil Bs.)"
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white sm:col-span-2"
        />

        <select
          value={type}
          onChange={(e) => setType(e.target.value as AccountType)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        >
          <option value="CASH">Efectivo</option>
          <option value="BANK">Banco</option>
          <option value="WALLET">Billetera</option>
          <option value="CARD">Tarjeta</option>
        </select>

        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        >
          <option value="USD">USD ($)</option>
          <option value="VES">VES (Bs.)</option>
          <option value="USDT">USDT</option>
          <option value="EUR">EUR (€)</option>
        </select>

        <input
          type="number"
          step="0.01"
          value={initialBalance}
          onChange={(e) => setInitialBalance(e.target.value)}
          placeholder="Saldo inicial"
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        />

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
        >
          <Plus className="h-4 w-4" />
          Crear
        </button>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 sm:col-span-2 lg:col-span-6">
            {error}
          </p>
        )}
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/50"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                  {typeLabels[acc.type]}
                </span>
                <h2 className="mt-2 text-sm font-semibold text-stone-900 dark:text-white">
                  {acc.name}
                </h2>
              </div>
              <button
                onClick={() => handleDelete(acc.id)}
                title="Archivar cuenta"
                className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-baseline justify-between border-t border-stone-100 pt-3 dark:border-stone-800">
              <span className="text-xs text-stone-500">Saldo inicial</span>
              <span className="tabular-nums text-base font-semibold text-stone-900 dark:text-stone-100">
                {acc.initialBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}{' '}
                {acc.currency}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
