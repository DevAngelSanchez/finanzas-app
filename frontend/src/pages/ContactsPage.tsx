import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Pencil, Plus, Search, Trash2, User } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import MobileSheet from '../components/MobileSheet';
import ResponsiveModal from '../components/ResponsiveModal';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import { invalidateAfterContactChange, useContactsQuery } from '../lib/queries';
import type { Contact, ContactDetail, ContactType } from '../types';

export default function ContactsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<ContactDetail | null>(null);
  const [filterType, setFilterType] = useState<string>('');
  const [search, setSearch] = useState('');
  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);

  const { data: contacts = [] } = useContactsQuery({ type: filterType, search });

  const [name, setName] = useState('');
  const [type, setType] = useState<ContactType>('COMPANY');
  const [documentId, setDocumentId] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Edit contact modal state
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<ContactType>('COMPANY');
  const [editDocumentId, setEditDocumentId] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deletingContact, setDeletingContact] = useState<Contact | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          documentId: documentId || undefined,
          phone: phone || undefined,
          notes: notes || undefined,
        }),
      });
      setName('');
      setDocumentId('');
      setPhone('');
      setNotes('');
      setMobileCreateOpen(false);
      await invalidateAfterContactChange(queryClient);
      toast.success('Contacto creado correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el contacto.');
    }
  };

  const openEditModal = (contact: Contact) => {
    setEditingContact(contact);
    setEditName(contact.name);
    setEditType(contact.type);
    setEditDocumentId(contact.documentId ?? '');
    setEditPhone(contact.phone ?? '');
    setEditEmail(contact.email ?? '');
    setEditNotes(contact.notes ?? '');
    setEditError(null);
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      await apiRequest(`/contacts/${editingContact.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          type: editType,
          documentId: editDocumentId || undefined,
          phone: editPhone || undefined,
          email: editEmail || undefined,
          notes: editNotes || undefined,
        }),
      });
      const updatedId = editingContact.id;
      setEditingContact(null);
      await invalidateAfterContactChange(queryClient);
      if (selected?.id === updatedId) {
        const detail = await apiRequest<ContactDetail>(`/contacts/${updatedId}`);
        setSelected(detail);
      }
      toast.success('Contacto actualizado correctamente.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'No se pudo actualizar el contacto.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSelect = async (id: string) => {
    const detail = await apiRequest<ContactDetail>(`/contacts/${id}`);
    setSelected(detail);
  };

  const handleConfirmDelete = async () => {
    if (!deletingContact) return;
    await apiRequest(`/contacts/${deletingContact.id}`, { method: 'DELETE' });
    if (selected?.id === deletingContact.id) setSelected(null);
    setDeletingContact(null);
    await invalidateAfterContactChange(queryClient);
    toast.success('Contacto eliminado. Los movimientos asociados quedaron desenlazados.');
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
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          placeholder="Cédula / RIF (opcional)"
          className="neu-input h-10 rounded-xl px-3 text-sm"
        />
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Teléfono (opcional)"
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
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            placeholder="Cédula / RIF (opcional, ej. V-5184158)"
            className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Teléfono Pago Móvil (opcional, ej. 0412...)"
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                        {c.documentId ? ` · ${c.documentId}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(c);
                      }}
                      title="Editar contacto"
                      className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingContact(c);
                      }}
                      title="Eliminar contacto"
                      className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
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

      {/* Contact History Modal (Animated Mobile Sheet + Desktop Modal) */}
      <ResponsiveModal
        open={Boolean(selected)}
        title={selected?.name || 'Detalle de contacto'}
        subtitle={
          selected ? selected.phone || selected.email || selected.notes || 'Historial de movimientos' : undefined
        }
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => openEditModal(selected)}
                className="neu-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar contacto
              </button>
            </div>

            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {selected.transactions.length === 0 ? (
                <p className="neu-inset-sm rounded-2xl py-6 text-center text-xs text-slate-500">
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
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Edit Contact Modal */}
      <ResponsiveModal
        open={Boolean(editingContact)}
        title="Editar contacto"
        subtitle={editingContact?.name}
        onClose={() => setEditingContact(null)}
        maxWidthClass="md:max-w-md"
      >
        <form onSubmit={handleUpdate} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-slate-500">Nombre o empresa</label>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Tipo</label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as ContactType)}
                className="neu-input h-11 w-full rounded-xl px-3 text-sm"
              >
                <option value="COMPANY">Empresa / Comercio</option>
                <option value="PERSON">Persona</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Cédula / RIF</label>
              <input
                type="text"
                value={editDocumentId}
                onChange={(e) => setEditDocumentId(e.target.value)}
                placeholder="Ej. V-5184158"
                className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Teléfono</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="Opcional"
                className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Correo</label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Opcional"
                className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">Nota / RIF</label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Opcional"
              className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>
          {editError && <p className="text-xs text-rose-600 dark:text-rose-400">{editError}</p>}
          <button
            type="submit"
            disabled={savingEdit}
            className="neu-btn-primary flex min-h-[48px] w-full items-center justify-center rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            {savingEdit ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      </ResponsiveModal>

      {/* Delete Contact Confirmation */}
      <ConfirmModal
        open={Boolean(deletingContact)}
        title="¿Eliminar contacto?"
        message={`Vas a eliminar a "${deletingContact?.name ?? ''}". Si tiene movimientos asociados, se conservarán pero quedarán sin contacto enlazado.`}
        confirmLabel="Sí, eliminar"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingContact(null)}
      />
    </div>
  );
}
