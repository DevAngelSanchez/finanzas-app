import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { API_URL, apiRequest, getStoredToken } from '../lib/api';
import { buildTransactionsCsv, downloadCsv } from '../lib/csv';
import { estimateConversion, formatMoney } from '../lib/currency';
import type {
  Account,
  Category,
  Contact,
  Currency,
  LatestRates,
  Transaction,
  TransactionsResponse,
  TransactionType,
} from '../types';

const CURRENCIES: Currency[] = ['USD', 'VES', 'USDT', 'EUR'];

export default function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [response, setResponse] = useState<TransactionsResponse | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [rates, setRates] = useState<LatestRates | null>(null);

  // Detail modal/drawer state
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);

  // Mobile sheet toggles & desktop form toggle
  const [mobileNewOpen, setMobileNewOpen] = useState(() => searchParams.get('new') === '1');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showDesktopForm, setShowDesktopForm] = useState(true);

  // Form state
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [originalAmount, setOriginalAmount] = useState('');
  const [originalCurrency, setOriginalCurrency] = useState<Currency>('USD');
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [contactId, setContactId] = useState('');
  const [manualRate, setManualRate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterCurrency, setFilterCurrency] = useState('');
  const [filterContactId, setFilterContactId] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setMobileNewOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadReferences = useCallback(async () => {
    const [acc, cat, con, r] = await Promise.all([
      apiRequest<Account[]>('/accounts'),
      apiRequest<Category[]>('/categories'),
      apiRequest<Contact[]>('/contacts'),
      apiRequest<LatestRates>('/exchange-rates/latest'),
    ]);
    setAccounts(acc);
    setCategories(cat);
    setContacts(con);
    setRates(r);
  }, []);

  const loadTransactions = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (filterType) params.set('type', filterType);
    if (filterCurrency) params.set('currency', filterCurrency);
    if (filterContactId) params.set('contactId', filterContactId);
    if (filterFrom) params.set('from', filterFrom);
    if (filterTo) params.set('to', filterTo);
    params.set('limit', '100');

    const data = await apiRequest<TransactionsResponse>(`/transactions?${params.toString()}`);
    setResponse(data);
  }, [search, filterType, filterCurrency, filterContactId, filterFrom, filterTo]);

  useEffect(() => {
    void loadReferences();
  }, [loadReferences]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    if (!selectedTx?.receiptId) {
      setReceiptBlobUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    const token = getStoredToken();
    fetch(`${API_URL}/receipts/${selectedTx.receiptId}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setReceiptBlobUrl(objectUrl);
        }
      })
      .catch(() => {});

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedTx]);

  const preview = estimateConversion(
    Number(originalAmount),
    originalCurrency,
    rates,
    manualRate ? Number(manualRate) : undefined,
  );

  const filteredCategories = categories.filter((c) =>
    type === 'INCOME' ? c.type === 'INCOME' : c.type === 'EXPENSE',
  );

  const activeFiltersCount = [
    filterType,
    filterCurrency,
    filterContactId,
    filterFrom,
    filterTo,
  ].filter(Boolean).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type,
          originalAmount: Number(originalAmount),
          originalCurrency,
          transactionDate: `${transactionDate}T12:00:00.000Z`,
          description: description || undefined,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          contactId: contactId || undefined,
          manualRate: manualRate ? Number(manualRate) : undefined,
        }),
      });
      setOriginalAmount('');
      setDescription('');
      setManualRate('');
      setMobileNewOpen(false);
      await loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/transactions/${id}`, { method: 'DELETE' });
    if (selectedTx?.id === id) setSelectedTx(null);
    await loadTransactions();
  };

  const handleExportCsv = () => {
    if (!response?.data.length) return;
    const csv = buildTransactionsCsv(response.data);
    downloadCsv(`finanzas-movimientos-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const clearFilters = () => {
    setSearch('');
    setFilterType('');
    setFilterCurrency('');
    setFilterContactId('');
    setFilterFrom('');
    setFilterTo('');
  };

  const summary = response?.summary;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Desktop Header */}
      <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 dark:text-white">
            Movimientos e Historial
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Registra gastos e ingresos con anclaje histórico en USD y Bs. a la tasa del día.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportCsv}
            disabled={!response?.data.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            onClick={() => setShowDesktopForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
          >
            {showDesktopForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showDesktopForm ? 'Ocultar formulario' : 'Nuevo movimiento'}
          </button>
        </div>
      </div>

      {/* Mobile Compact Summary + Action Row */}
      <section className="space-y-3 md:hidden">
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900/60">
          <div>
            <p className="text-[10px] text-stone-500">Ingresos</p>
            <p className="tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-stone-500">Gastos</p>
            <p className="tabular-nums text-sm font-semibold text-rose-700 dark:text-rose-400">
              {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-stone-500">Neto</p>
            <p className="tabular-nums text-sm font-semibold text-stone-900 dark:text-white">
              {formatMoney(summary?.netUsd ?? 0, 'USD')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar movimiento..."
              className="h-10 w-full rounded-xl border border-stone-300 bg-white pr-3 pl-9 text-sm text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`relative flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium ${
              activeFiltersCount > 0
                ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                : 'border-stone-300 bg-white text-stone-700 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {activeFiltersCount > 0 ? activeFiltersCount : 'Filtros'}
          </button>
          <button
            type="button"
            onClick={() => setMobileNewOpen(true)}
            className="flex h-10 items-center gap-1 rounded-xl bg-stone-900 px-3.5 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-950"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
        </div>

        {mobileFiltersOpen && (
          <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-white p-3.5 dark:border-stone-800 dark:bg-stone-900">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Todos los tipos</option>
                <option value="EXPENSE">Gastos</option>
                <option value="INCOME">Ingresos</option>
              </select>
              <select
                value={filterCurrency}
                onChange={(e) => setFilterCurrency(e.target.value)}
                className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Todas monedas</option>
                <option value="USD">USD</option>
                <option value="VES">VES</option>
                <option value="USDT">USDT</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <select
              value={filterContactId}
              onChange={(e) => setFilterContactId(e.target.value)}
              className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            >
              <option value="">Todos los contactos</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="h-10 rounded-xl border border-stone-300 bg-white px-2.5 text-xs text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              />
              <input
                type="date"
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
                className="h-10 rounded-xl border border-stone-300 bg-white px-2.5 text-xs text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              />
            </div>
            <div className="flex justify-between pt-1">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!response?.data.length}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-stone-300"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Desktop Summary Cards */}
      <section className="hidden gap-4 md:grid md:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs text-stone-500 dark:text-stone-400">Ingresos (filtro actual)</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-stone-500">
            {formatMoney(summary?.totalIncomeVes ?? 0, 'VES')}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs text-stone-500 dark:text-stone-400">Gastos (filtro actual)</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-rose-700 dark:text-rose-400">
            {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-stone-500">
            {formatMoney(summary?.totalExpenseVes ?? 0, 'VES')}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60">
          <p className="text-xs text-stone-500 dark:text-stone-400">Balance neto</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-stone-900 dark:text-white">
            {formatMoney(summary?.netUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-stone-500">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>
        </div>
      </section>

      {/* Desktop New Transaction Form */}
      {showDesktopForm && (
        <form
          onSubmit={handleSubmit}
          className="hidden space-y-4 rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/60 md:block"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 text-xs dark:border-stone-800 dark:bg-stone-950">
              <button
                type="button"
                onClick={() => {
                  setType('EXPENSE');
                  setCategoryId('');
                }}
                className={`rounded-md px-3.5 py-1.5 font-medium ${
                  type === 'EXPENSE'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                Gasto
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('INCOME');
                  setCategoryId('');
                }}
                className={`rounded-md px-3.5 py-1.5 font-medium ${
                  type === 'INCOME'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                Ingreso
              </button>
            </div>

            {preview && (
              <div className="tabular-nums flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-300">
                <span>Anclado: {formatMoney(preview.usd, 'USD')}</span>
                <span className="text-stone-400">|</span>
                <span>{formatMoney(preview.ves, 'VES')}</span>
                <span className="text-stone-500">(Tasa {preview.rateUsed.toFixed(2)})</span>
              </div>
            )}
          </div>

          <div className="grid gap-3 lg:grid-cols-4 xl:grid-cols-6">
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={originalAmount}
              onChange={(e) => setOriginalAmount(e.target.value)}
              placeholder="Monto"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            />
            <select
              value={originalCurrency}
              onChange={(e) => setOriginalCurrency(e.target.value as Currency)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            >
              <option value="USD">USD ($)</option>
              <option value="VES">VES (Bs.)</option>
              <option value="USDT">USDT</option>
              <option value="EUR">EUR (€)</option>
            </select>
            <input
              type="date"
              required
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            />
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            >
              <option value="">Cuenta (opcional)</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            >
              <option value="">Categoría (opcional)</option>
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            >
              <option value="">Contacto / Empresa</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción o concepto..."
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white lg:col-span-2 xl:col-span-4"
            />
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              value={manualRate}
              onChange={(e) => setManualRate(e.target.value)}
              placeholder="Tasa manual (opcional)"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
            >
              {saving ? 'Guardando...' : 'Guardar movimiento'}
            </button>
          </div>
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </form>
      )}

      {/* Desktop Filters */}
      <section className="hidden gap-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/40 md:grid md:grid-cols-3 lg:grid-cols-6 xl:grid-cols-7">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar descripción, contacto, producto..."
            className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        >
          <option value="">Todos los tipos</option>
          <option value="EXPENSE">Gastos</option>
          <option value="INCOME">Ingresos</option>
        </select>
        <select
          value={filterCurrency}
          onChange={(e) => setFilterCurrency(e.target.value)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        >
          <option value="">Todas las monedas</option>
          <option value="USD">USD</option>
          <option value="VES">VES</option>
          <option value="USDT">USDT</option>
          <option value="EUR">EUR</option>
        </select>
        <select
          value={filterContactId}
          onChange={(e) => setFilterContactId(e.target.value)}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        >
          <option value="">Todos los contactos</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2 xl:col-span-2">
          <input
            type="date"
            value={filterFrom}
            onChange={(e) => setFilterFrom(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
          />
          <input
            type="date"
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
          />
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-lg border border-stone-300 px-2.5 text-xs text-stone-600 hover:bg-stone-100 dark:border-stone-800 dark:text-stone-400 dark:hover:bg-stone-800"
          >
            Limpiar
          </button>
        </div>
      </section>

      {/* Mobile Bank-Style Feed List */}
      <section className="space-y-2 md:hidden">
        {!response || response.data.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/50">
            No hay movimientos registrados con estos filtros.
          </div>
        ) : (
          response.data.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => setSelectedTx(tx)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 text-left active:scale-[0.99] dark:border-stone-800 dark:bg-stone-900/60"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-stone-900 dark:text-white">
                    {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                  </p>
                  {tx.createdViaAi && (
                    <span className="shrink-0 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      IA
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-stone-500">
                  {tx.transactionDate.slice(0, 10)}
                  {tx.contact ? ` · ${tx.contact.name}` : ''}
                  {tx.category ? ` · ${tx.category.name}` : ''}
                </p>
              </div>

              <div className="tabular-nums shrink-0 text-right">
                <p
                  className={`text-sm font-semibold ${
                    tx.type === 'INCOME'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-stone-900 dark:text-white'
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '-'}
                  {formatMoney(tx.amountUsd, 'USD')}
                </p>
                <p className="text-[11px] text-stone-500">{formatMoney(tx.amountVes, 'VES')}</p>
              </div>
            </button>
          ))
        )}
      </section>

      {/* Desktop History Table + Side Detail Drawer */}
      <div className="hidden gap-6 md:grid lg:grid-cols-3">
        <div
          className={`overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900/50 ${
            selectedTx ? 'lg:col-span-2' : 'lg:col-span-3'
          }`}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Concepto / Contacto</th>
                <th className="px-4 py-3">Categoría / Cuenta</th>
                <th className="px-4 py-3 text-right">Monto Original</th>
                <th className="px-4 py-3 text-right">Anclado USD / Bs.</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
              {!response || response.data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-stone-500">
                    No hay movimientos registrados con estos filtros.
                  </td>
                </tr>
              ) : (
                response.data.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className={`cursor-pointer transition hover:bg-stone-50 dark:hover:bg-stone-900/80 ${
                      selectedTx?.id === tx.id ? 'bg-stone-100/70 dark:bg-stone-800/50' : ''
                    }`}
                  >
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-xs text-stone-500">
                      {tx.transactionDate.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-stone-900 dark:text-white">
                          {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                        </p>
                        {tx.createdViaAi && (
                          <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                            IA
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500">
                        {tx.contact ? tx.contact.name : 'Sin contacto'}
                        {tx.items && tx.items.length > 0 ? ` · ${tx.items.length} productos` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-500">
                      <p className="text-stone-800 dark:text-stone-200">
                        {tx.category?.name || 'Sin categoría'}
                      </p>
                      <p>{tx.account?.name || 'Sin cuenta'}</p>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right">
                      <span
                        className={
                          tx.type === 'INCOME'
                            ? 'font-medium text-emerald-700 dark:text-emerald-400'
                            : 'text-stone-700 dark:text-stone-300'
                        }
                      >
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.originalAmount, tx.originalCurrency)}
                      </span>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right">
                      <p className="text-sm font-medium text-stone-900 dark:text-white">
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {formatMoney(tx.amountVes, 'VES')} · Tasa {tx.exchangeRateUsed.toFixed(2)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(tx);
                          }}
                          title="Ver detalle"
                          className="rounded-md p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-white"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(tx.id);
                          }}
                          title="Eliminar movimiento"
                          className="rounded-md p-1.5 text-stone-400 hover:bg-stone-100 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selectedTx && (
          <aside className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/70">
            <div className="flex items-start justify-between gap-2 border-b border-stone-200 pb-3 dark:border-stone-800">
              <div>
                <p className="text-xs text-stone-500">{selectedTx.transactionDate.slice(0, 10)}</p>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                  {selectedTx.description || 'Detalle de movimiento'}
                </h2>
              </div>
              <button
                onClick={() => setSelectedTx(null)}
                className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="tabular-nums grid grid-cols-2 gap-3 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs dark:border-stone-800 dark:bg-stone-950">
              <div>
                <p className="text-stone-500">Anclado USD</p>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  {formatMoney(selectedTx.amountUsd, 'USD')}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Anclado Bs.</p>
                <p className="text-sm font-semibold text-stone-900 dark:text-white">
                  {formatMoney(selectedTx.amountVes, 'VES')}
                </p>
              </div>
              <div className="col-span-2 text-[11px] text-stone-500">
                Tasa aplicada: {selectedTx.exchangeRateUsed.toFixed(4)} ({selectedTx.rateSource})
              </div>
            </div>

            {selectedTx.items && selectedTx.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Desglose de productos ({selectedTx.items.length})
                </p>
                <div className="divide-y divide-stone-100 rounded-lg border border-stone-200 dark:divide-stone-800 dark:border-stone-800">
                  {selectedTx.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="text-stone-900 dark:text-stone-100">{item.name}</p>
                        <p className="text-[11px] text-stone-500">
                          {item.quantity} × {item.unitPrice.toFixed(2)}
                        </p>
                      </div>
                      <span className="tabular-nums font-medium text-stone-900 dark:text-stone-100">
                        {item.totalPrice.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {receiptBlobUrl && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Recibo adjunto
                </p>
                <div className="overflow-hidden rounded-lg border border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-950">
                  <img
                    src={receiptBlobUrl}
                    alt="Recibo adjunto"
                    className="max-h-72 w-full object-contain"
                  />
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile New Transaction Bottom Sheet */}
      {mobileNewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileNewOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="safe-bottom max-h-[90vh] w-full space-y-3.5 overflow-y-auto rounded-t-2xl border-t border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                Nuevo movimiento
              </h2>
              <button
                type="button"
                onClick={() => setMobileNewOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1 text-sm dark:bg-stone-950">
              <button
                type="button"
                onClick={() => {
                  setType('EXPENSE');
                  setCategoryId('');
                }}
                className={`rounded-lg py-2 font-medium ${
                  type === 'EXPENSE'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                    : 'text-stone-500'
                }`}
              >
                Gasto
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('INCOME');
                  setCategoryId('');
                }}
                className={`rounded-lg py-2 font-medium ${
                  type === 'INCOME'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                    : 'text-stone-500'
                }`}
              >
                Ingreso
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOriginalCurrency(c)}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                    originalCurrency === c
                      ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                      : 'border-stone-200 bg-stone-50 text-stone-600 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-400'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                placeholder="Monto"
                className="h-11 rounded-xl border border-stone-300 bg-white px-3.5 text-base font-medium text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              />
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              />
            </div>

            {preview && (
              <div className="tabular-nums rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-300">
                Anclado: <strong>{formatMoney(preview.usd, 'USD')}</strong> ·{' '}
                {formatMoney(preview.ves, 'VES')}
              </div>
            )}

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción o concepto..."
              className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Categoría</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Cuenta</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              >
                <option value="">Contacto</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                inputMode="decimal"
                step="0.0001"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                placeholder="Tasa manual (opc.)"
                className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
              />
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-stone-900 text-sm font-semibold text-white dark:bg-stone-100 dark:text-stone-950"
            >
              {saving ? 'Guardando...' : 'Guardar movimiento'}
            </button>
          </form>
        </div>
      )}

      {/* Mobile Transaction Detail Bottom Sheet */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setSelectedTx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="safe-bottom max-h-[85vh] w-full space-y-4 overflow-y-auto rounded-t-2xl border-t border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-stone-500">{selectedTx.transactionDate.slice(0, 10)}</p>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                  {selectedTx.description || 'Detalle de movimiento'}
                </h2>
                <p className="text-xs text-stone-500">
                  {selectedTx.contact?.name || 'Sin contacto'} ·{' '}
                  {selectedTx.category?.name || 'Sin categoría'}
                </p>
              </div>
              <button
                onClick={() => setSelectedTx(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="tabular-nums grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs dark:border-stone-800 dark:bg-stone-950">
              <div>
                <p className="text-stone-500">Anclado USD</p>
                <p className="text-base font-semibold text-stone-900 dark:text-white">
                  {formatMoney(selectedTx.amountUsd, 'USD')}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Anclado Bs.</p>
                <p className="text-base font-semibold text-stone-900 dark:text-white">
                  {formatMoney(selectedTx.amountVes, 'VES')}
                </p>
              </div>
              <div className="col-span-2 text-[11px] text-stone-500">
                Original: {formatMoney(selectedTx.originalAmount, selectedTx.originalCurrency)} ·
                Tasa {selectedTx.exchangeRateUsed.toFixed(4)} ({selectedTx.rateSource})
              </div>
            </div>

            {selectedTx.items && selectedTx.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Productos ({selectedTx.items.length})
                </p>
                <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 dark:divide-stone-800 dark:border-stone-800">
                  {selectedTx.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span>{item.name}</span>
                      <span className="tabular-nums font-medium">{item.totalPrice.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {receiptBlobUrl && (
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-950">
                <img
                  src={receiptBlobUrl}
                  alt="Recibo adjunto"
                  className="max-h-64 w-full object-contain"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleDelete(selectedTx.id)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 text-sm font-medium text-rose-600 dark:border-rose-900/50 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
              Eliminar movimiento
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
