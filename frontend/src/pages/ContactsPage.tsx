import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Plus, Search, Trash2, User, X } from 'lucide-react';
import MobileSheet from '../components/MobileSheet';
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
    <div className="space-y-6">
      <div className="hidden md:block">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">
          Contactos y Comercios
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Personas y empresas a las que pagas o de las que recibes dinero.
        </p>
      </div>

      {/* Mobile Search + Add */}
      <div className="flex items-center gap-2.5 md:hidden">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar contacto..."
            className="neu-input h-10 w-full rounded-xl pr-3 pl-9 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => setMobileCreateOpen(true)}
          className="neu-btn-primary flex h-10 items-center gap-1 rounded-xl px-3.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Nuevo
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
          placeholder="Nombre o empresa (ej. Farmatodo)"
          className="neu-input h-10 rounded-xl px-3 text-sm lg:col-span-2"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ContactType)}
          className="neu-input h-10 rounded-xl px-3 text-sm"
        >
          <option value="COMPANY">Empresa / Comercio</option>
          <option value="PERSON">Persona</option>
        </select>
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Teléfono (opcional)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Nota / RIF (opcional)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />
        <button
          type="submit"
          className="neu-btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 lg:col-span-6">{error}</p>
        )}
      </form>

      {/* Mobile Bottom Sheet Form */}
      <MobileSheet
        open={mobileCreateOpen}
        title="Nuevo contacto"
        subtitle="Persona o empresa / comercio"
        onClose={() => setMobileCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre o empresa (ej. Farmatodo)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ContactType)}
            className="neu-input h-11 w-full rounded-xl px-3 text-sm"
          >
            <option value="COMPANY">Empresa / Comercio</option>
            <option value="PERSON">Persona</option>
          </select>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Teléfono (opcional)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nota / RIF (opcional)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            Agregar contacto
          </button>
        </form>
      </MobileSheet>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative hidden min-w-[240px] flex-1 md:block">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar contacto o empresa..."
            className="neu-input h-10 w-full rounded-xl pr-3 pl-9 text-sm"
          />
        </div>
        <div className="neu-inset inline-flex rounded-2xl p-1 text-xs">
          {[
            { value: '', label: 'Todos' },
            { value: 'COMPANY', label: 'Empresas' },
            { value: 'PERSON', label: 'Personas' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilterType(tab.value)}
              className={`rounded-xl px-3.5 py-1.5 font-semibold ${
                filterType === tab.value
                  ? 'neu-card-sm text-slate-900 dark:text-white'
                  : 'text-slate-500'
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
              ? 'grid gap-4 sm:grid-cols-2 lg:col-span-2'
              : 'grid gap-4 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3 xl:grid-cols-4'
          }
        >
          {contacts.length === 0 ? (
            <p className="neu-inset col-span-full rounded-2xl p-6 text-center text-xs text-slate-500">
              No hay contactos registrados todavía.
            </p>
          ) : (
            contacts.map((c) => (
              <div
                key={c.id}
                onClick={() => handleSelect(c.id)}
                className={`cursor-pointer rounded-3xl p-4 transition ${
                  selected?.id === c.id ? 'neu-inset' : 'neu-card hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="neu-inset-sm flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300">
                      {c.type === 'COMPANY' ? (
                        <Building2 className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-white">{c.name}</p>
                      <p className="text-[11px] text-slate-500">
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
                    className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="tabular-nums mt-4 grid grid-cols-2 gap-2 border-t neu-divider pt-3 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-500">Pagado</p>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatMoney(c.totalPaidUsd ?? 0, 'USD')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500">Recibido</p>
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">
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
          <aside className="neu-card hidden rounded-3xl p-5 lg:block">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  {selected.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {selected.phone || selected.notes || 'Historial de movimientos'}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="neu-btn rounded-full p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {selected.transactions.length === 0 ? (
                <p className="text-xs text-slate-500">Sin movimientos asociados aún.</p>
              ) : (
                selected.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="neu-card-sm flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {tx.description || tx.category?.name || 'Movimiento'}
                      </p>
                      <p className="text-[11px] text-slate-500">{tx.transactionDate.slice(0, 10)}</p>
                    </div>
                    <div className="tabular-nums text-right">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[10px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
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
          className="fixed inset-0 z-50 flex h-[100dvh] items-end bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-card neu-sheet-enter safe-bottom max-h-[80dvh] w-full space-y-3 overflow-y-auto rounded-t-3xl p-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  {selected.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {selected.phone || selected.notes || 'Historial de movimientos'}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="neu-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {selected.transactions.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Sin movimientos asociados aún.
                </p>
              ) : (
                selected.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="neu-card-sm flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {tx.description || tx.category?.name || 'Movimiento'}
                      </p>
                      <p className="text-[11px] text-slate-500">{tx.transactionDate.slice(0, 10)}</p>
                    </div>
                    <div className="tabular-nums text-right">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {tx.type === 'INCOME' ? '+' : '-'}
                        {formatMoney(tx.amountUsd, 'USD')}
                      </p>
                      <p className="text-[10px] text-slate-500">{formatMoney(tx.amountVes, 'VES')}</p>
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
