import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Plus, Search, Trash2, User, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import type { Contact, ContactDetail, ContactType } from '../types';

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<ContactDetail | null>(null);
  const [filterType, setFilterType] = useState<string>('');
  const [search, setSearch] = useState('');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<ContactType>('COMPANY');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadContacts = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterType) params.set('type', filterType);
    if (search.trim()) params.set('search', search.trim());
    const data = await apiRequest<Contact[]>(`/contacts?${params.toString()}`);
    setContacts(data);
  }, [filterType, search]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          phone: phone || undefined,
          notes: notes || undefined,
        }),
      });
      setName('');
      setPhone('');
      setNotes('');
      setMobileCreateOpen(false);
      await loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el contacto.');
    }
  };

  const handleSelect = async (id: string) => {
    const detail = await apiRequest<ContactDetail>(`/contacts/${id}`);
    setSelected(detail);
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/contacts/${id}`, { method: 'DELETE' });
    if (selected?.id === id) setSelected(null);
    await loadContacts();
  };

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="hidden md:block">
        <h1 className="text-xl font-semibold text-stone-900 dark:text-white">
          Contactos y Comercios
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Personas y empresas a las que pagas o de las que recibes dinero.
        </p>
      </div>

      {/* Mobile Search + Add */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar contacto..."
            className="h-10 w-full rounded-xl border border-stone-300 bg-white pr-3 pl-9 text-sm text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={() => setMobileCreateOpen((v) => !v)}
          className="flex h-10 items-center gap-1 rounded-xl bg-stone-900 px-3.5 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-950"
        >
          <Plus className="h-4 w-4" />
          Nuevo
        </button>
      </div>

      <form
        onSubmit={handleCreate}
        className={`${
          mobileCreateOpen ? 'grid' : 'hidden md:grid'
        } gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/60 sm:grid-cols-2 md:rounded-xl lg:grid-cols-6`}
      >
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre o empresa (ej. Farmatodo)"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white sm:col-span-2 md:h-auto md:rounded-lg md:py-2"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ContactType)}
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        >
          <option value="COMPANY">Empresa / Comercio</option>
          <option value="PERSON">Persona</option>
        </select>
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Teléfono (opcional)"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Nota / RIF (opcional)"
          className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white md:h-auto md:rounded-lg md:py-2"
        />
        <button
          type="submit"
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 text-sm font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white md:h-auto md:rounded-lg md:py-2"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 sm:col-span-2 lg:col-span-6">
            {error}
          </p>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative hidden min-w-[240px] flex-1 md:block">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar contacto o empresa..."
            className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
          />
        </div>
        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 text-xs dark:border-stone-800 dark:bg-stone-900">
          {[
            { value: '', label: 'Todos' },
            { value: 'COMPANY', label: 'Empresas' },
            { value: 'PERSON', label: 'Personas' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilterType(tab.value)}
              className={`rounded-md px-3 py-1.5 font-medium ${
                filterType === tab.value
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div
          className={
            selected
              ? 'grid gap-3 sm:grid-cols-2 lg:col-span-2'
              : 'grid gap-3 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3 xl:grid-cols-4'
          }
        >
          {contacts.length === 0 ? (
            <p className="col-span-full rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/40 md:rounded-xl">
              No hay contactos registrados todavía.
            </p>
          ) : (
            contacts.map((c) => (
              <div
                key={c.id}
                onClick={() => handleSelect(c.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition md:rounded-xl ${
                  selected?.id === c.id
                    ? 'border-stone-500 bg-stone-50 dark:bg-stone-900'
                    : 'border-stone-200 bg-white hover:border-stone-300 dark:border-stone-800 dark:bg-stone-900/50 dark:hover:border-stone-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                      {c.type === 'COMPANY' ? (
                        <Building2 className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-stone-900 dark:text-white">
                        {c.name}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {c.type === 'COMPANY' ? 'Empresa' : 'Persona'} · {c.transactionsCount ?? 0}{' '}
                        mov.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(c.id);
                    }}
                    className="rounded-md p-1.5 text-stone-400 hover:bg-stone-100 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="tabular-nums mt-4 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3 text-xs dark:border-stone-800">
                  <div>
                    <p className="text-[10px] text-stone-500">Pagado</p>
                    <p className="font-medium text-stone-800 dark:text-stone-200">
                      {formatMoney(c.totalPaidUsd ?? 0, 'USD')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-stone-500">Recibido</p>
                    <p className="font-medium text-emerald-700 dark:text-emerald-400">
                      {formatMoney(c.totalReceivedUsd ?? 0, 'USD')}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Side Panel */}
        {selected && (
          <aside className="hidden rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900/70 lg:block">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                  {selected.name}
                </h2>
                <p className="text-xs text-stone-500">
                  {selected.phone || selected.notes || 'Historial de movimientos'}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {selected.transactions.length === 0 ? (
                <p className="text-xs text-stone-500">Sin movimientos asociados aún.</p>
              ) : (
                selected.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs dark:border-stone-800 dark:bg-stone-950"
                  >
                    <div>
                      <p className="font-medium text-stone-800 dark:text-stone-200">
                        {tx.description || tx.category?.name || 'Movimiento'}
                      </p>
                      <p className="text-[11px] text-stone-500">{tx.transactionDate.slice(0, 10)}</p>
                    </div>
                    <div className="tabular-nums text-right">
                      <p className="font-medium text-stone-900 dark:text-stone-100">
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[10px] text-stone-500">{formatMoney(tx.amountVes, 'VES')}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Contact History Bottom Sheet */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="safe-bottom max-h-[80vh] w-full space-y-3 overflow-y-auto rounded-t-2xl border-t border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                  {selected.name}
                </h2>
                <p className="text-xs text-stone-500">
                  {selected.phone || selected.notes || 'Historial de movimientos'}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {selected.transactions.length === 0 ? (
                <p className="py-4 text-center text-xs text-stone-500">
                  Sin movimientos asociados aún.
                </p>
              ) : (
                selected.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs dark:border-stone-800 dark:bg-stone-950"
                  >
                    <div>
                      <p className="font-medium text-stone-800 dark:text-stone-200">
                        {tx.description || tx.category?.name || 'Movimiento'}
                      </p>
                      <p className="text-[11px] text-stone-500">{tx.transactionDate.slice(0, 10)}</p>
                    </div>
                    <div className="tabular-nums text-right">
                      <p className="font-medium text-stone-900 dark:text-stone-100">
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[10px] text-stone-500">{formatMoney(tx.amountVes, 'VES')}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
