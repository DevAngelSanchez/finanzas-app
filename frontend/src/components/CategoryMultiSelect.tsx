import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { invalidateAfterCategoryChange } from '../lib/queries';
import type { Category, CategoryType } from '../types';

interface CategoryMultiSelectProps {
  categories: Category[];
  type: CategoryType;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

const QUICK_COLORS = ['#475569', '#0f766e', '#0369a1', '#b45309', '#be123c', '#6d28d9'];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[n];
}

export default function CategoryMultiSelect({
  categories,
  type,
  selectedIds,
  onChange,
}: CategoryMultiSelectProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );

  const normalizedInput = normalizeText(newName);

  const { exactMatch, similarMatches } = useMemo(() => {
    if (normalizedInput.length < 2) {
      return { exactMatch: null as Category | null, similarMatches: [] as Category[] };
    }

    const exact = filtered.find((c) => normalizeText(c.name) === normalizedInput) ?? null;
    if (exact) {
      return { exactMatch: exact, similarMatches: [] as Category[] };
    }

    const similar = filtered.filter((c) => {
      const norm = normalizeText(c.name);
      if (norm.includes(normalizedInput) || normalizedInput.includes(norm)) return true;
      const maxDist = Math.min(norm.length, normalizedInput.length) >= 5 ? 2 : 1;
      return levenshtein(norm, normalizedInput) <= maxDist;
    });

    return { exactMatch: null, similarMatches: similar.slice(0, 3) };
  }, [filtered, normalizedInput]);

  const toggleCategory = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const selectExisting = (cat: Category) => {
    if (!selectedIds.includes(cat.id)) {
      onChange([...selectedIds, cat.id]);
    }
    setNewName('');
    setAdding(false);
  };

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (trimmed.length < 2 || exactMatch) return;
    setCreating(true);
    try {
      const color = QUICK_COLORS[filtered.length % QUICK_COLORS.length];
      const created = await apiRequest<Category>('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: trimmed, type, color }),
      });
      await invalidateAfterCategoryChange(queryClient);
      onChange([...selectedIds, created.id]);
      setNewName('');
      setAdding(false);
      toast.success(`Categoría "${created.name}" creada.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo crear la categoría.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs text-slate-500">
          Categorías {selectedIds.length > 0 ? `(${selectedIds.length})` : '(opcional)'}
        </label>
        {selectedIds.length > 1 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            Limpiar
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {filtered.map((c) => {
          const active = selectedIds.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggleCategory(c.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'neu-inset text-slate-900 dark:text-white'
                  : 'neu-btn text-slate-600 dark:text-slate-300'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: c.color || '#475569' }}
              />
              {c.name}
              {active && <Check className="h-3 w-3" />}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            adding
              ? 'neu-inset text-slate-900 dark:text-white'
              : 'neu-btn text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          {adding ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          {adding ? 'Cerrar' : 'Nueva'}
        </button>
      </div>

      {adding && (
        <div className="neu-inset-sm space-y-2 rounded-2xl p-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (exactMatch) selectExisting(exactMatch);
                  else void handleCreate();
                }
              }}
              placeholder="Ej. Supermercado, Gym, Mascotas..."
              className="neu-input h-9 flex-1 rounded-xl px-3 text-xs"
            />
            {!exactMatch && (
              <button
                type="button"
                disabled={creating || newName.trim().length < 2}
                onClick={() => void handleCreate()}
                className="neu-btn-primary inline-flex h-9 items-center gap-1 rounded-xl px-3 text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {creating ? '...' : 'Crear'}
              </button>
            )}
          </div>

          {exactMatch && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
              <span>
                Ya existe <strong>{exactMatch.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => selectExisting(exactMatch)}
                className="font-bold underline"
              >
                Seleccionar
              </button>
            </div>
          )}

          {!exactMatch && similarMatches.length > 0 && (
            <div className="space-y-1.5 rounded-xl bg-slate-500/8 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
              <p>¿Ya tienes una similar?</p>
              <div className="flex flex-wrap gap-1.5">
                {similarMatches.map((sim) => (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => selectExisting(sim)}
                    className="neu-btn inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    Usar «{sim.name}»
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
