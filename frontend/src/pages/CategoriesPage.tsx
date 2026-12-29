import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Category, CategoryType } from '../types';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState<CategoryType>('EXPENSE');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#57534e');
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
        <div>
          <h1 className="text-xl font-semibold text-stone-900 dark:text-white">Categorías</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Personaliza tus categorías de gastos e ingresos.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 text-sm dark:border-stone-800 dark:bg-stone-900">
          <button
            onClick={() => setFilter('EXPENSE')}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              filter === 'EXPENSE'
                ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
            }`}
          >
            Gastos
          </button>
          <button
            onClick={() => setFilter('INCOME')}
            className={`rounded-md px-4 py-1.5 font-medium transition ${
              filter === 'INCOME'
                ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400'
            }`}
          >
            Ingresos
          </button>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60"
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`Nueva categoría de ${filter === 'EXPENSE' ? 'gasto' : 'ingreso'}...`}
          className="min-w-[220px] flex-1 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-9 w-11 cursor-pointer rounded-lg border border-stone-300 bg-white p-1 dark:border-stone-800 dark:bg-stone-950"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
        {error && <p className="w-full text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((cat) => (
          <div
            key={cat.id}
            className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900/50"
          >
            <div className="flex items-center gap-3">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: cat.color || '#57534e' }}
              />
              <span className="text-sm font-medium text-stone-900 dark:text-stone-100">
                {cat.name}
              </span>
            </div>
            <button
              onClick={() => handleDelete(cat.id)}
              className="rounded-md p-1.5 text-stone-400 hover:bg-stone-100 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
