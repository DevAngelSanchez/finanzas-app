import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Category, CategoryType } from '../types';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState<CategoryType>('EXPENSE');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#475569');
  const [error, setError] = useState<string | null>(null);

  const loadCategories = async () => {
    const data = await apiRequest<Category[]>('/categories');
    setCategories(data);
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({ name, type: filter, color }),
      });
      setName('');
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la categoría.');
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/categories/${id}`, { method: 'DELETE' });
    await loadCategories();
  };

  const visible = categories.filter((c) => c.type === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="hidden md:block">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Categorías</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Personaliza tus categorías de gastos e ingresos.
          </p>
        </div>

        <div className="neu-inset inline-flex rounded-2xl p-1 text-sm">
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
      </div>

      <form onSubmit={handleCreate} className="neu-card flex flex-wrap items-center gap-3 rounded-3xl p-4">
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

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((cat) => (
          <div
            key={cat.id}
            className="neu-card-sm flex items-center justify-between rounded-2xl px-4 py-3.5"
          >
            <div className="flex items-center gap-3">
              <span
                className="h-3.5 w-3.5 rounded-full shadow-xs"
                style={{ backgroundColor: cat.color || '#475569' }}
              />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {cat.name}
              </span>
            </div>
            <button
              onClick={() => handleDelete(cat.id)}
              className="neu-btn rounded-xl p-1.5 text-slate-500 hover:text-rose-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
