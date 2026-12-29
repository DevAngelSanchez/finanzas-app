import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import MobileSheet from '../components/MobileSheet';
import { apiRequest } from '../lib/api';
import { parseDecimal, sanitizeDecimalInput } from '../lib/number';
import type { Account, AccountType, Currency } from '../types';

const typeLabels: Record<AccountType, string> = {
  CASH: 'Efectivo',
  BANK: 'Banco / Pago Móvil',
  WALLET: 'Billetera Digital',
  CARD: 'Tarjeta',
};

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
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
          initialBalance: parseDecimal(initialBalance) || 0,
        }),
      });
      setName('');
      setInitialBalance('0');
      setMobileCreateOpen(false);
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
      <div className="hidden md:block">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">Cuentas y Billeteras</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Registra dónde guardas y mueves tu dinero (Efectivo USD, Pago Móvil Bs., Binance, Tarjetas).
        </p>
      </div>

      {/* Mobile Action Header */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {accounts.length} cuentas activas
        </p>
        <button
          type="button"
          onClick={() => setMobileCreateOpen(true)}
          className="neu-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Nueva cuenta
        </button>
      </div>

      {/* Desktop Form */}
      <form
        onSubmit={handleCreate}
        className="neu-card hidden gap-3 rounded-3xl p-5 md:grid lg:grid-cols-6"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre (ej. Mercantil Bs.)"
          className="neu-input h-10 rounded-xl px-3 text-sm lg:col-span-2"
        />

        <select
          value={type}
          onChange={(e) => setType(e.target.value as AccountType)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="CASH">Efectivo</option>
          <option value="BANK">Banco</option>
          <option value="WALLET">Billetera</option>
          <option value="CARD">Tarjeta</option>
        </select>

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
          type="text"
          inputMode="decimal"
          value={initialBalance}
          onChange={(e) => setInitialBalance(sanitizeDecimalInput(e.target.value))}
          placeholder="Saldo inicial (ej. 100,50)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />

        <button
          type="submit"
          disabled={saving}
          className="neu-btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Crear
        </button>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 lg:col-span-6">{error}</p>
        )}
      </form>

      {/* Mobile Bottom Sheet Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title="Nueva cuenta"
        subtitle="Efectivo, banco, billetera digital o tarjeta"
        onClose={() => setMobileCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej. Mercantil Bs.)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              className="neu-input h-11 rounded-xl px-3 text-sm"
            >
              <option value="CASH">Efectivo</option>
              <option value="BANK">Banco</option>
              <option value="WALLET">Billetera</option>
              <option value="CARD">Tarjeta</option>
            </select>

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

          <input
            type="text"
            inputMode="decimal"
            value={initialBalance}
            onChange={(e) => setInitialBalance(sanitizeDecimalInput(e.target.value))}
            placeholder="Saldo inicial (ej. 100,50)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Creando...' : 'Crear cuenta'}
          </button>
        </form>
      </MobileSheet>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {accounts.map((acc) => (
          <div key={acc.id} className="neu-card flex flex-col justify-between rounded-3xl p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="neu-inset-sm inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {typeLabels[acc.type]}
                </span>
                <h2 className="mt-2.5 text-sm font-bold text-slate-800 dark:text-white">
                  {acc.name}
                </h2>
              </div>
              <button
                onClick={() => handleDelete(acc.id)}
                title="Archivar cuenta"
                className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-baseline justify-between border-t neu-divider pt-3">
              <span className="text-xs text-slate-500">Saldo inicial</span>
              <span className="tabular-nums text-base font-bold text-slate-900 dark:text-white">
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
