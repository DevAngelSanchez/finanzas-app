import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, Image, Loader2, Trash2, Upload } from 'lucide-react';
import { apiRequest, apiUpload } from '../lib/api';
import { estimateConversion, formatMoney } from '../lib/currency';
import type {
  Account,
  Category,
  Contact,
  ContactType,
  Currency,
  ExtractedReceiptItem,
  LatestRates,
  ScanReceiptResponse,
  TransactionType,
} from '../types';

const CURRENCIES: Currency[] = ['USD', 'VES', 'USDT', 'EUR'];

export default function ScanReceiptPage() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [rates, setRates] = useState<LatestRates | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [scanResult, setScanResult] = useState<ScanReceiptResponse | null>(null);

  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [contactId, setContactId] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactType, setNewContactType] = useState<ContactType>('COMPANY');
  const [createContactIfMissing, setCreateContactIfMissing] = useState(true);
  const [manualRate, setManualRate] = useState('');
  const [items, setItems] = useState<ExtractedReceiptItem[]>([]);

  useEffect(() => {
    Promise.all([
      apiRequest<Account[]>('/accounts'),
      apiRequest<Category[]>('/categories'),
      apiRequest<Contact[]>('/contacts'),
      apiRequest<LatestRates>('/exchange-rates/latest'),
    ])
      .then(([acc, cat, con, r]) => {
        setAccounts(acc);
        setCategories(cat);
        setContacts(con);
        setRates(r);
      })
      .catch(() => {});
  }, []);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setScanResult(null);
    setPreviewUrl(URL.createObjectURL(file));
    setScanning(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiUpload<ScanReceiptResponse>('/receipts/scan', formData);

      setScanResult(res);
      setType(res.extracted.type);
      setAmount(res.extracted.amount ? String(res.extracted.amount) : '');
      setCurrency(res.extracted.currency);
      setTransactionDate(res.extracted.transactionDate);
      setDescription(res.extracted.description);
      setCategoryId(res.matchedCategoryId ?? '');
      setContactId(res.matchedContactId ?? '');
      setNewContactName(res.extracted.merchantName ?? '');
      setNewContactType(res.extracted.merchantType);
      setCreateContactIfMissing(!res.matchedContactId && Boolean(res.extracted.merchantName));
      setItems(res.extracted.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo analizar la imagen.');
    } finally {
      setScanning(false);
    }
  };

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!scanResult) return;

    setError(null);
    setSaving(true);
    try {
      await apiRequest(`/receipts/${scanResult.receipt.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          originalAmount: Number(amount),
          originalCurrency: currency,
          transactionDate: `${transactionDate}T12:00:00.000Z`,
          description: description || undefined,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          contactId: contactId || undefined,
          newContactName: !contactId ? newContactName || undefined : undefined,
          newContactType,
          createContactIfMissing: !contactId && createContactIfMissing,
          manualRate: manualRate ? Number(manualRate) : undefined,
          items,
        }),
      });
      navigate('/transactions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const conversion = estimateConversion(
    Number(amount),
    currency,
    rates,
    manualRate ? Number(manualRate) : undefined,
  );

  const filteredCategories = categories.filter((c) =>
    type === 'INCOME' ? c.type === 'INCOME' : c.type === 'EXPENSE',
  );

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="hidden md:block">
        <h1 className="text-xl font-semibold text-stone-900 dark:text-white">
          Escáner Inteligente de Recibos (IA)
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Sube una foto de factura, ticket o comprobante de Pago Móvil. Gemini extraerá los datos automáticamente.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Mobile Native-Feel Capture Actions */}
      <div className="grid grid-cols-2 gap-3 md:hidden">
        <label className="flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-stone-900 px-4 py-3 text-center text-stone-50 active:scale-[0.98] dark:bg-stone-100 dark:text-stone-950">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <Camera className="h-5 w-5" />
          <span className="text-xs font-semibold">Tomar Foto</span>
        </label>

        <label className="flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-stone-300 bg-white px-4 py-3 text-center text-stone-900 active:scale-[0.98] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100">
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <Image className="h-5 w-5" />
          <span className="text-xs font-semibold">Galería / Captura</span>
        </label>
      </div>

      {scanning && (
        <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900 md:hidden">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-stone-600 dark:text-stone-300" />
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-white">
              Analizando con Gemini...
            </p>
            <p className="text-xs text-stone-500">Extrayendo monto, comercio y productos</p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
        {/* Desktop Dropzone + Shared Preview */}
        <section className={`space-y-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/50 md:rounded-xl md:p-5 ${!previewUrl ? 'hidden md:block' : ''}`}>
          <label className="hidden cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 px-6 py-10 text-center transition hover:border-stone-500 dark:border-stone-700 dark:bg-stone-950/60 md:flex">
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              data-testid="receipt-file-input"
            />
            {scanning ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-stone-600 dark:text-stone-300" />
                <p className="mt-3 text-sm font-medium text-stone-900 dark:text-white">
                  Analizando imagen con Gemini...
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Detectando tipo de movimiento, comercio, monto y productos.
                </p>
              </>
            ) : (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-stone-900 dark:text-white">
                  Haz clic para subir o tomar foto del recibo
                </p>
                <p className="mt-1 text-xs text-stone-500">JPG, PNG o WEBP (máx. 10 MB)</p>
              </>
            )}
          </label>

          {previewUrl && (
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-950">
              <img
                src={previewUrl}
                alt="Vista previa del recibo"
                className="max-h-56 w-full object-contain md:max-h-[480px]"
              />
            </div>
          )}
        </section>

        {/* Extracted Draft Form */}
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900/50 md:rounded-xl md:p-5">
          {!scanResult ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center text-center text-stone-400 md:min-h-[300px]">
              <Camera className="h-8 w-8 text-stone-400 dark:text-stone-600" />
              <p className="mt-3 max-w-xs text-sm text-stone-500">
                Toma una foto o elige un recibo para extraer monto, comercio y productos automáticamente.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-stone-800">
                <div className="grid grid-cols-2 rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs dark:border-stone-800 dark:bg-stone-950">
                  <button
                    type="button"
                    onClick={() => setType('EXPENSE')}
                    className={`rounded-lg px-4 py-2 font-medium ${
                      type === 'EXPENSE'
                        ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                        : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    Gasto
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('INCOME')}
                    className={`rounded-lg px-4 py-2 font-medium ${
                      type === 'INCOME'
                        ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-white'
                        : 'text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    Ingreso
                  </button>
                </div>

                <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-700 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-300">
                  Confianza IA: {Math.round(scanResult.extracted.confidence * 100)}%
                </span>
              </div>

              {conversion && (
                <div className="tabular-nums rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-300">
                  Anclado:{' '}
                  <strong className="text-stone-900 dark:text-white">
                    {formatMoney(conversion.usd, 'USD')}
                  </strong>{' '}
                  · {formatMoney(conversion.ves, 'VES')} (Tasa {conversion.rateUsed.toFixed(2)})
                </div>
              )}

              {/* Touch-friendly Currency Pills */}
              <div className="grid grid-cols-4 gap-1.5">
                {CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                      currency === c
                        ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                        : 'border-stone-200 bg-stone-50 text-stone-600 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-400'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-stone-500">Monto</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base font-medium text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-stone-500">Fecha</label>
                  <input
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-stone-500">Descripción</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-stone-500">Categoría</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                  >
                    <option value="">Sin categoría</option>
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-stone-500">Cuenta</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                  >
                    <option value="">Opcional</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3.5 dark:border-stone-800 dark:bg-stone-950/60">
                <label className="block text-xs text-stone-500">Contacto / Comercio</label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                >
                  <option value="">Nuevo o sin vincular</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {!contactId && (
                  <div className="space-y-2 pt-1">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={newContactName}
                        onChange={(e) => setNewContactName(e.target.value)}
                        placeholder="Nombre detectado..."
                        className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white sm:col-span-2"
                      />
                      <select
                        value={newContactType}
                        onChange={(e) => setNewContactType(e.target.value as ContactType)}
                        className="h-10 rounded-xl border border-stone-300 bg-white px-2.5 text-sm text-stone-900 outline-none dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                      >
                        <option value="COMPANY">Empresa</option>
                        <option value="PERSON">Persona</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                      <input
                        type="checkbox"
                        checked={createContactIfMissing}
                        onChange={(e) => setCreateContactIfMissing(e.target.checked)}
                      />
                      Guardar automáticamente en mis Contactos
                    </label>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs text-stone-500">Tasa manual (opcional)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.0001"
                  min="0.0001"
                  value={manualRate}
                  onChange={(e) => setManualRate(e.target.value)}
                  placeholder="Dejar vacío para usar tasa BCV"
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-stone-900 outline-none focus:border-stone-500 dark:border-stone-800 dark:bg-stone-950 dark:text-white"
                />
              </div>

              {items.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                    Productos detectados ({items.length})
                  </p>
                  <div className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-stone-50 dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-950">
                    {items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                        <div>
                          <p className="font-medium text-stone-900 dark:text-stone-200">{item.name}</p>
                          <p className="text-[11px] text-stone-500">
                            {item.quantity} × {item.unitPrice.toFixed(2)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums font-medium text-stone-900 dark:text-stone-200">
                            {item.totalPrice.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-200 hover:text-rose-600 dark:hover:bg-stone-800 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-3 text-sm font-semibold text-stone-50 transition active:scale-[0.99] hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Guardando movimiento...' : 'Confirmar y Guardar Movimiento'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
