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

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);

  const [mobileNewOpen, setMobileNewOpen] = useState(() => searchParams.get('new') === '1');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showDesktopForm, setShowDesktopForm] = useState(true);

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
    <div className="space-y-5 md:space-y-6">
      {/* Desktop Header */}
      <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">
            Movimientos e Historial
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Registra gastos e ingresos con anclaje histórico en USD y Bs. a la tasa del día.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportCsv}
            disabled={!response?.data.length}
            className="neu-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            onClick={() => setShowDesktopForm((v) => !v)}
            className="neu-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold"
          >
            {showDesktopForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showDesktopForm ? 'Ocultar formulario' : 'Nuevo movimiento'}
          </button>
        </div>
      </div>

      {/* Mobile Compact Summary + Action Row */}
      <section className="space-y-3.5 md:hidden">
        <div className="neu-card grid grid-cols-3 gap-2 rounded-2xl p-3.5">
          <div>
            <p className="text-[10px] text-slate-500">Ingresos</p>
            <p className="tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500">Gastos</p>
            <p className="tabular-nums text-sm font-bold text-rose-600 dark:text-rose-400">
              {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-slate-500">Neto</p>
            <p className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
              {formatMoney(summary?.netUsd ?? 0, 'USD')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar movimiento..."
              className="neu-input h-10 w-full rounded-xl pr-3 pl-9 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
              activeFiltersCount > 0
                ? 'neu-inset text-slate-900 dark:text-white'
                : 'neu-btn text-slate-700 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {activeFiltersCount > 0 ? activeFiltersCount : 'Filtros'}
          </button>
          <button
            type="button"
            onClick={() => setMobileNewOpen(true)}
            className="neu-btn-primary flex h-10 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
        </div>

        {mobileFiltersOpen && (
          <div className="neu-card space-y-2.5 rounded-2xl p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="neu-input h-10 rounded-xl px-3 text-sm"
              >
                <option value="">Todos los tipos</option>
                <option value="EXPENSE">Gastos</option>
                <option value="INCOME">Ingresos</option>
              </select>
              <select
                value={filterCurrency}
                onChange={(e) => setFilterCurrency(e.target.value)}
                className="neu-input h-10 rounded-xl px-3 text-sm"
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
              className="neu-input h-10 w-full rounded-xl px-3 text-sm"
            >
              <option value="">Todos los contactos</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="neu-input h-10 rounded-xl px-2.5 text-xs"
              />
              <input
                type="date"
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
                className="neu-input h-10 rounded-xl px-2.5 text-xs"
              />
            </div>
            <div className="flex justify-between pt-1">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!response?.data.length}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Desktop Summary Cards */}
      <section className="hidden gap-5 md:grid md:grid-cols-3">
        <div className="neu-card rounded-2xl p-4">
          <p className="text-xs text-slate-500">Ingresos (filtro actual)</p>
          <p className="tabular-nums mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(summary?.totalIncomeUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-slate-500">
            {formatMoney(summary?.totalIncomeVes ?? 0, 'VES')}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-4">
          <p className="text-xs text-slate-500">Gastos (filtro actual)</p>
          <p className="tabular-nums mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
            {formatMoney(summary?.totalExpenseUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-slate-500">
            {formatMoney(summary?.totalExpenseVes ?? 0, 'VES')}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-4">
          <p className="text-xs text-slate-500">Balance neto</p>
          <p className="tabular-nums mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {formatMoney(summary?.netUsd ?? 0, 'USD')}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-slate-500">
            {formatMoney(summary?.netVes ?? 0, 'VES')}
          </p>
        </div>
      </section>

      {/* Desktop New Transaction Form */}
      {showDesktopForm && (
        <form onSubmit={handleSubmit} className="neu-card hidden space-y-4 rounded-3xl p-5 md:block">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="neu-inset inline-flex rounded-xl p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setType('EXPENSE');
                  setCategoryId('');
                }}
                className={`rounded-lg px-4 py-1.5 font-semibold ${
                  type === 'EXPENSE'
                    ? 'neu-card-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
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
                className={`rounded-lg px-4 py-1.5 font-semibold ${
                  type === 'INCOME'
                    ? 'neu-card-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Ingreso
              </button>
            </div>

            {preview && (
              <div className="neu-inset-sm tabular-nums flex flex-wrap items-center gap-3 rounded-xl px-3.5 py-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Anclado: {formatMoney(preview.usd, 'USD')}</span>
                <span className="text-slate-400">|</span>
                <span>{formatMoney(preview.ves, 'VES')}</span>
                <span className="text-slate-500">(Tasa {preview.rateUsed.toFixed(2)})</span>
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
              className="neu-input h-10 rounded-xl px-3 text-sm"
            />
            <select
              value={originalCurrency}
              onChange={(e) => setOriginalCurrency(e.target.value as Currency)}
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
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              className="neu-input h-10 rounded-xl px-3 text-sm"
            />
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="neu-input h-10 rounded-xl px-3 text-sm"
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
              className="neu-input h-10 rounded-xl px-3 text-sm"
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
              className="neu-input h-10 rounded-xl px-3 text-sm"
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
              className="neu-input h-10 rounded-xl px-3 text-sm lg:col-span-2 xl:col-span-4"
            />
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              value={manualRate}
              onChange={(e) => setManualRate(e.target.value)}
              placeholder="Tasa manual (opcional)"
              className="neu-input h-10 rounded-xl px-3 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="neu-btn-primary h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar movimiento'}
            </button>
          </div>
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </form>
      )}

      {/* Desktop Filters */}
      <section className="neu-card-sm hidden gap-3 rounded-2xl p-4 md:grid md:grid-cols-3 lg:grid-cols-6 xl:grid-cols-7">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar descripción, contacto, producto..."
            className="neu-input h-10 w-full rounded-xl pr-3 pl-9 text-sm"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="">Todos los tipos</option>
          <option value="EXPENSE">Gastos</option>
          <option value="INCOME">Ingresos</option>
        </select>
        <select
          value={filterCurrency}
          onChange={(e) => setFilterCurrency(e.target.value)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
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
          className="neu-input h-10 rounded-xl px-3 text-sm"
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
            className="neu-input h-10 w-full rounded-xl px-2.5 text-xs"
          />
          <input
            type="date"
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
            className="neu-input h-10 w-full rounded-xl px-2.5 text-xs"
          />
          <button
            type="button"
            onClick={clearFilters}
            className="neu-btn rounded-xl px-3 text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Limpiar
          </button>
        </div>
      </section>

      {/* Mobile Feed List */}
      <section className="space-y-3 md:hidden">
        {!response || response.data.length === 0 ? (
          <div className="neu-inset rounded-2xl p-8 text-center text-xs text-slate-500">
            No hay movimientos registrados con estos filtros.
          </div>
        ) : (
          response.data.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => setSelectedTx(tx)}
              className="neu-card-sm flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left active:scale-[0.99]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">
                    {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                  </p>
                  {tx.createdViaAi && (
                    <span className="neu-inset-sm shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      IA
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {tx.transactionDate.slice(0, 10)}
                  {tx.contact ? ` · ${tx.contact.name}` : ''}
                  {tx.category ? ` · ${tx.category.name}` : ''}
                </p>
              </div>

              <div className="tabular-nums shrink-0 text-right">
                <p
                  className={`text-sm font-bold ${
                    tx.type === 'INCOME'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '-'}
                  {formatMoney(tx.amountUsd, 'USD')}
                </p>
                <p className="text-[11px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
              </div>
            </button>
          ))
        )}
      </section>

      {/* Desktop History Table + Side Detail Drawer */}
      <div className="hidden gap-6 md:grid lg:grid-cols-3">
        <div
          className={`neu-card overflow-x-auto rounded-3xl p-2 ${
            selectedTx ? 'lg:col-span-2' : 'lg:col-span-3'
          }`}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b neu-divider text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Concepto / Contacto</th>
                <th className="px-4 py-3">Categoría / Cuenta</th>
                <th className="px-4 py-3 text-right">Monto Original</th>
                <th className="px-4 py-3 text-right">Anclado USD / Bs.</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y neu-divider">
              {!response || response.data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No hay movimientos registrados con estos filtros.
                  </td>
                </tr>
              ) : (
                response.data.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className={`cursor-pointer transition ${
                      selectedTx?.id === tx.id ? 'bg-slate-400/10' : 'hover:bg-slate-400/5'
                    }`}
                  >
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {tx.transactionDate.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-800 dark:text-white">
                          {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                        </p>
                        {tx.createdViaAi && (
                          <span className="neu-inset-sm rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            IA
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {tx.contact ? tx.contact.name : 'Sin contacto'}
                        {tx.items && tx.items.length > 0 ? ` · ${tx.items.length} productos` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <p className="font-medium text-slate-700 dark:text-slate-200">
                        {tx.category?.name || 'Sin categoría'}
                      </p>
                      <p>{tx.account?.name || 'Sin cuenta'}</p>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right">
                      <span
                        className={
                          tx.type === 'INCOME'
                            ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.originalAmount, tx.originalCurrency)}
                      </span>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatMoney(tx.amountVes, 'VES')} · Tasa {tx.exchangeRateUsed.toFixed(2)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(tx);
                          }}
                          title="Ver detalle"
                          className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(tx.id);
                          }}
                          title="Eliminar movimiento"
                          className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
          <aside className="neu-card space-y-4 rounded-3xl p-5">
            <div className="flex items-start justify-between gap-2 border-b neu-divider pb-3">
              <div>
                <p className="text-xs text-slate-500">{selectedTx.transactionDate.slice(0, 10)}</p>
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  {selectedTx.description || 'Detalle de movimiento'}
                </h2>
              </div>
              <button
                onClick={() => setSelectedTx(null)}
                className="neu-btn rounded-full p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="neu-inset tabular-nums grid grid-cols-2 gap-3 rounded-2xl p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Anclado USD</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(selectedTx.amountUsd, 'USD')}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Anclado Bs.</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(selectedTx.amountVes, 'VES')}
                </p>
              </div>
              <div className="col-span-2 text-[11px] text-slate-500">
                Tasa aplicada: {selectedTx.exchangeRateUsed.toFixed(4)} ({selectedTx.rateSource})
              </div>
            </div>

            {selectedTx.items && selectedTx.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Desglose de productos ({selectedTx.items.length})
                </p>
                <div className="space-y-1.5">
                  {selectedTx.items.map((item) => (
                    <div
                      key={item.id}
                      className="neu-card-sm flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-100">{item.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.quantity} × {item.unitPrice.toFixed(2)}
                        </p>
                      </div>
                      <span className="tabular-nums font-semibold">{item.totalPrice.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {receiptBlobUrl && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recibo adjunto
                </p>
                <div className="neu-inset overflow-hidden rounded-2xl p-2">
                  <img
                    src={receiptBlobUrl}
                    alt="Recibo adjunto"
                    className="max-h-72 w-full rounded-xl object-contain"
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
          className="fixed inset-0 z-50 flex h-[100dvh] items-end bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileNewOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="neu-card neu-sheet-enter safe-bottom max-h-[88dvh] w-full space-y-3.5 overflow-y-auto rounded-t-3xl p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800 dark:text-white">
                Nuevo movimiento
              </h2>
              <button
                type="button"
                onClick={() => setMobileNewOpen(false)}
                className="neu-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-sm">
              <button
                type="button"
                onClick={() => {
                  setType('EXPENSE');
                  setCategoryId('');
                }}
                className={`rounded-xl py-2 font-semibold ${
                  type === 'EXPENSE'
                    ? 'neu-card-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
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
                className={`rounded-xl py-2 font-semibold ${
                  type === 'INCOME'
                    ? 'neu-card-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                Ingreso
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOriginalCurrency(c)}
                  className={`min-h-[40px] rounded-xl text-xs font-bold ${
                    originalCurrency === c
                      ? 'neu-inset text-slate-900 dark:text-white'
                      : 'neu-btn text-slate-500'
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
                className="neu-input h-11 rounded-xl px-3.5 text-base font-semibold"
              />
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="neu-input h-11 rounded-xl px-3 text-base"
              />
            </div>

            {preview && (
              <div className="neu-inset-sm tabular-nums rounded-xl px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300">
                Anclado: <strong>{formatMoney(preview.usd, 'USD')}</strong> ·{' '}
                {formatMoney(preview.ves, 'VES')}
              </div>
            )}

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción o concepto..."
              className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="neu-input h-11 rounded-xl px-3 text-sm"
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
                className="neu-input h-11 rounded-xl px-3 text-sm"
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
                className="neu-input h-11 rounded-xl px-3 text-sm"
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
                className="neu-input h-11 rounded-xl px-3 text-sm"
              />
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={saving}
              className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center rounded-2xl text-sm font-semibold"
            >
              {saving ? 'Guardando...' : 'Guardar movimiento'}
            </button>
          </form>
        </div>
      )}

      {/* Mobile Transaction Detail Bottom Sheet */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] items-end bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setSelectedTx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-card neu-sheet-enter safe-bottom max-h-[85dvh] w-full space-y-4 overflow-y-auto rounded-t-3xl p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">{selectedTx.transactionDate.slice(0, 10)}</p>
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  {selectedTx.description || 'Detalle de movimiento'}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedTx.contact?.name || 'Sin contacto'} ·{' '}
                  {selectedTx.category?.name || 'Sin categoría'}
                </p>
              </div>
              <button
                onClick={() => setSelectedTx(null)}
                className="neu-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="neu-inset tabular-nums grid grid-cols-2 gap-3 rounded-2xl p-3.5 text-xs">
              <div>
                <p className="text-slate-500">Anclado USD</p>
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {formatMoney(selectedTx.amountUsd, 'USD')}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Anclado Bs.</p>
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {formatMoney(selectedTx.amountVes, 'VES')}
                </p>
              </div>
              <div className="col-span-2 text-[11px] text-slate-500">
                Original: {formatMoney(selectedTx.originalAmount, selectedTx.originalCurrency)} ·
                Tasa {selectedTx.exchangeRateUsed.toFixed(4)} ({selectedTx.rateSource})
              </div>
            </div>

            {selectedTx.items && selectedTx.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Productos ({selectedTx.items.length})
                </p>
                <div className="space-y-1.5">
                  {selectedTx.items.map((item) => (
                    <div
                      key={item.id}
                      className="neu-card-sm flex items-center justify-between rounded-xl px-3.5 py-2 text-xs"
                    >
                      <span>{item.name}</span>
                      <span className="tabular-nums font-semibold">{item.totalPrice.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {receiptBlobUrl && (
              <div className="neu-inset overflow-hidden rounded-2xl p-2">
                <img
                  src={receiptBlobUrl}
                  alt="Recibo adjunto"
                  className="max-h-64 w-full rounded-xl object-contain"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleDelete(selectedTx.id)}
              className="neu-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-rose-600 dark:text-rose-400"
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
