import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import MobileSheet from '../components/MobileSheet';
import ResponsiveModal from '../components/ResponsiveModal';
import TransactionDetailModal from '../components/TransactionDetailModal';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import {
  invalidateAfterCategoryChange,
  invalidateAfterTransactionChange,
  useCategoriesQuery,
} from '../lib/queries';
import type { Category, CategoryType, Transaction, TransactionsResponse } from '../types';

export default function CategoriesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: categories = [] } = useCategoriesQuery();
  const [filter, setFilter] = useState<CategoryType>('EXPENSE');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#475569');
  const [error, setError] = useState<string | null>(null);

  // Detailed category view state
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [categoryTxs, setCategoryTxs] = useState<Transaction[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

  const openCategoryDetail = useCallback(async (cat: Category) => {
    setSelectedCategory(cat);
    setFilter(cat.type);
    setLoadingDetail(true);
    try {
      const res = await apiRequest<TransactionsResponse>(
        `/transactions?categoryId=${encodeURIComponent(cat.id)}&limit=100`,
      );
      setCategoryTxs(res.data);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    const preselectedId = searchParams.get('selected');
    if (preselectedId && categories.length > 0) {
      const match = categories.find((c) => c.id === preselectedId);
      if (match) {
        void openCategoryDetail(match);
      }
      setSearchParams({}, { replace: true });
    }
  }, [categories, openCategoryDetail, searchParams, setSearchParams]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({ name, type: filter, color }),
      });
      setName('');
      setMobileCreateOpen(false);
      await invalidateAfterCategoryChange(queryClient);
      toast.success('Categoría creada correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la categoría.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCategory) return;
    await apiRequest(`/categories/${deletingCategory.id}`, { method: 'DELETE' });
    if (selectedCategory?.id === deletingCategory.id) setSelectedCategory(null);
    setDeletingCategory(null);
    await invalidateAfterCategoryChange(queryClient);
    toast.success('Categoría eliminada. Los movimientos asociados quedaron desenlazados.');
  };

  const handleDeleteTx = async (id: string) => {
    await apiRequest(`/transactions/${id}`, { method: 'DELETE' });
    setSelectedTx(null);
    await invalidateAfterTransactionChange(queryClient);
    toast.success('Movimiento eliminado correctamente.');
    if (selectedCategory) {
      await openCategoryDetail(selectedCategory);
    }
  };

  const visible = categories.filter((c) => c.type === filter);
  const detailTotalUsd = categoryTxs.reduce((acc, tx) => acc + tx.amountUsd, 0);
  const detailTotalVes = categoryTxs.reduce((acc, tx) => acc + tx.amountVes, 0);

  const detailContent = (
    <div className="space-y-4">
      <div className="neu-inset tabular-nums grid grid-cols-2 gap-3 rounded-2xl p-3.5 text-xs">
        <div>
          <p className="text-slate-500">Total USD</p>
          <p className="text-base font-bold text-slate-900 dark:text-white">
            {formatMoney(detailTotalUsd, 'USD')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-slate-500">Total Bs.</p>
          <p className="text-base font-bold text-slate-900 dark:text-white">
            {formatMoney(detailTotalVes, 'VES')}
          </p>
        </div>
      </div>

      <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
        {loadingDetail ? (
          <p className="py-6 text-center text-xs text-slate-500">Cargando movimientos...</p>
        ) : categoryTxs.length === 0 ? (
          <p className="neu-inset-sm rounded-2xl py-8 text-center text-xs text-slate-500">
            Aún no hay movimientos registrados en esta categoría.
          </p>
        ) : (
          categoryTxs.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => setSelectedTx(tx)}
              className="neu-card-sm flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:-translate-y-0.5 active:scale-[0.99]"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                  {tx.description || (tx.type === 'INCOME' ? 'Ingreso' : 'Gasto')}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {tx.transactionDate.slice(0, 10)}
                  {tx.account ? ` · ${tx.type === 'INCOME' ? 'En' : 'De'} ${tx.account.name}` : ''}
                  {tx.contact ? ` · ${tx.contact.name}` : ''}
                </p>
              </div>
              <div className="tabular-nums shrink-0 text-right">
                <p
                  className={`font-bold ${
                    tx.type === 'INCOME'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '-'}
                  {formatMoney(tx.amountUsd, 'USD')}
                </p>
                <p className="text-[10px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Categorías</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Toca cualquier categoría para ver todos los movimientos asociados a ella.
          </p>
        </div>

        <div className="flex w-full items-center justify-between gap-2.5 md:w-auto">
          <div className="neu-inset grid flex-1 grid-cols-2 rounded-2xl p-1 text-sm md:inline-flex md:flex-none">
            <button
              onClick={() => setFilter('EXPENSE')}
              className={`rounded-xl px-5 py-1.5 font-semibold transition ${
                filter === 'EXPENSE'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Gastos
            </button>
            <button
              onClick={() => setFilter('INCOME')}
              className={`rounded-xl px-5 py-1.5 font-semibold transition ${
                filter === 'INCOME'
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              Ingresos
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileCreateOpen(true)}
            className="neu-btn-primary inline-flex h-10 shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold md:hidden"
          >
            <Plus className="h-4 w-4" />
            Nueva
          </button>
        </div>
      </div>

      {/* Desktop Form */}
      <form
        onSubmit={handleCreate}
        className="neu-card hidden flex-wrap items-center gap-3 rounded-3xl p-4 md:flex"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`Nueva categoría de ${filter === 'EXPENSE' ? 'gasto' : 'ingreso'}...`}
          className="neu-input h-10 min-w-[200px] flex-1 rounded-xl px-3.5 text-sm"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="neu-inset-sm h-10 w-12 cursor-pointer rounded-xl p-1"
        />
        <button
          type="submit"
          className="neu-btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
        {error && <p className="w-full text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </form>

      {/* Mobile Bottom Sheet Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title={`Nueva categoría de ${filter === 'EXPENSE' ? 'gasto' : 'ingreso'}`}
        onClose={() => setMobileCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="flex items-center gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Supermercado, Gimnasio..."
              className="neu-input h-11 flex-1 rounded-xl px-3.5 text-base"
            />
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="neu-inset-sm h-11 w-12 cursor-pointer rounded-xl p-1"
            />
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <button
            type="submit"
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            Agregar categoría
          </button>
        </form>
      </MobileSheet>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((cat) => (
          <div
            key={cat.id}
            className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3.5 transition ${
              selectedCategory?.id === cat.id ? 'neu-inset' : 'neu-card-sm hover:-translate-y-0.5'
            }`}
          >
            <button
              type="button"
              onClick={() => void openCategoryDetail(cat)}
              className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full shadow-xs"
                  style={{ backgroundColor: cat.color || '#475569' }}
                />
                <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {cat.name}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => setDeletingCategory(cat)}
              aria-label={`Eliminar ${cat.name}`}
              className="neu-btn shrink-0 rounded-xl p-1.5 text-slate-500 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Detailed Category Modal (Animated Mobile Sheet + Desktop Modal) */}
      <ResponsiveModal
        open={Boolean(selectedCategory)}
        title={selectedCategory?.name || 'Detalle de categoría'}
        subtitle={`${categoryTxs.length} movimientos asociados`}
        onClose={() => setSelectedCategory(null)}
      >
        {detailContent}
      </ResponsiveModal>

      {/* Transaction Detail Modal when tapping any movement inside a category */}
      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onDelete={handleDeleteTx}
      />

      {/* Delete Category Confirmation */}
      <ConfirmModal
        open={Boolean(deletingCategory)}
        title="¿Eliminar categoría?"
        message={`Vas a eliminar la categoría "${deletingCategory?.name ?? ''}". Si tiene movimientos asociados, se conservarán pero quedarán sin categoría enlazada.`}
        confirmLabel="Sí, eliminar"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingCategory(null)}
      />
    </div>
  );
}
