import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, Image, Loader2, Trash2, Upload } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest, apiUpload } from '../lib/api';
import { estimateConversion, formatMoney } from '../lib/currency';
import { parseDecimal, sanitizeDecimalInput } from '../lib/number';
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
  const toast = useToast();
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

    const parsedAmount = parseDecimal(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0.');
      return;
    }

    const parsedManualRate = manualRate ? parseDecimal(manualRate) : undefined;

    setError(null);
    setSaving(true);
    try {
      await apiRequest(`/receipts/${scanResult.receipt.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          originalAmount: parsedAmount,
          originalCurrency: currency,
          transactionDate: `${transactionDate}T12:00:00.000Z`,
          description: description || undefined,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          contactId: contactId || undefined,
          newContactName: !contactId ? newContactName || undefined : undefined,
          newContactType,
          createContactIfMissing: !contactId && createContactIfMissing,
          manualRate:
            parsedManualRate && Number.isFinite(parsedManualRate) ? parsedManualRate : undefined,
          items,
        }),
      });
      toast.success('Movimiento guardado desde el recibo.');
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
    parseDecimal(amount),
    currency,
    rates,
    manualRate ? parseDecimal(manualRate) : undefined,
  );

  const filteredCategories = categories.filter((c) =>
    type === 'INCOME' ? c.type === 'INCOME' : c.type === 'EXPENSE',
  );

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">
          Escáner Inteligente de Recibos (IA)
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sube una foto de factura, ticket o comprobante de Pago Móvil. Gemini extraerá los datos automáticamente.
        </p>
      </div>

      {error && (
        <div className="neu-inset-sm rounded-2xl px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Mobile Capture Pads */}
      <div className="grid grid-cols-2 gap-3.5 md:hidden">
        <label className="neu-btn-primary flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-center">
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

        <label className="neu-btn flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-center text-slate-800 dark:text-slate-100">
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
        <div className="neu-card-sm flex items-center gap-3 rounded-2xl p-4 md:hidden">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-slate-600 dark:text-slate-300" />
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              Analizando con Gemini...
            </p>
            <p className="text-xs text-slate-500">Extrayendo monto, comercio y productos</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          className={`neu-card space-y-4 rounded-3xl p-5 ${!previewUrl ? 'hidden md:block' : ''}`}
        >
          <label className="neu-inset hidden cursor-pointer flex-col items-center justify-center rounded-2xl px-6 py-10 text-center transition md:flex">
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              data-testid="receipt-file-input"
            />
            {scanning ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-slate-600 dark:text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-white">
                  Analizando imagen con Gemini...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Detectando tipo de movimiento, comercio, monto y productos.
                </p>
              </>
            ) : (
              <>
                <div className="neu-card-sm flex h-12 w-12 items-center justify-center rounded-2xl text-slate-700 dark:text-slate-200">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-white">
                  Haz clic para subir o tomar foto del recibo
                </p>
                <p className="mt-1 text-xs text-slate-500">JPG, PNG o WEBP (máx. 10 MB)</p>
              </>
            )}
          </label>

          {previewUrl && (
            <div className="neu-inset overflow-hidden rounded-2xl p-2">
              <img
                src={previewUrl}
                alt="Vista previa del recibo"
                className="max-h-56 w-full rounded-xl object-contain md:max-h-[480px]"
              />
            </div>
          )}
        </section>

        <section className="neu-card rounded-3xl p-5">
          {!scanResult ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center text-center text-slate-400 md:min-h-[300px]">
              <div className="neu-inset flex h-14 w-14 items-center justify-center rounded-2xl">
                <Camera className="h-6 w-6 text-slate-500" />
              </div>
              <p className="mt-4 max-w-xs text-sm text-slate-500 dark:text-slate-400">
                Toma una foto o elige un recibo para extraer monto, comercio y productos automáticamente.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="neu-inset grid grid-cols-2 rounded-2xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setType('EXPENSE')}
                    className={`rounded-xl px-4 py-2 font-semibold ${
                      type === 'EXPENSE'
                        ? 'neu-card-sm text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Gasto
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('INCOME')}
                    className={`rounded-xl px-4 py-2 font-semibold ${
                      type === 'INCOME'
                        ? 'neu-card-sm text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Ingreso
                  </button>
                </div>

                <span className="neu-inset-sm rounded-full px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Confianza IA: {Math.round(scanResult.extracted.confidence * 100)}%
                </span>
              </div>

              {conversion && (
                <div className="neu-inset-sm tabular-nums rounded-2xl px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  Anclado:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatMoney(conversion.usd, 'USD')}
                  </strong>{' '}
                  · {formatMoney(conversion.ves, 'VES')} (Tasa {conversion.rateUsed.toFixed(2)})
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                {CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
                      currency === c
                        ? 'neu-inset text-slate-900 dark:text-white'
                        : 'neu-btn text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Monto</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={amount}
                    onChange={(e) => setAmount(sanitizeDecimalInput(e.target.value))}
                    className="neu-input h-11 w-full rounded-xl px-3.5 text-base font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Fecha</label>
                  <input
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-500">Descripción</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Categoría</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="neu-input h-11 w-full rounded-xl px-3 text-sm"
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
                  <label className="mb-1 block text-xs text-slate-500">Cuenta</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="neu-input h-11 w-full rounded-xl px-3 text-sm"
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

              <div className="neu-inset-sm space-y-2.5 rounded-2xl p-3.5">
                <label className="block text-xs text-slate-500">Contacto / Comercio</label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="neu-input h-11 w-full rounded-xl px-3 text-sm"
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
                        className="neu-input h-10 rounded-xl px-3 text-sm sm:col-span-2"
                      />
                      <select
                        value={newContactType}
                        onChange={(e) => setNewContactType(e.target.value as ContactType)}
                        className="neu-input h-10 rounded-xl px-2.5 text-sm"
                      >
                        <option value="COMPANY">Empresa</option>
                        <option value="PERSON">Persona</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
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
                <label className="mb-1 block text-xs text-slate-500">Tasa manual (opcional)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualRate}
                  onChange={(e) => setManualRate(sanitizeDecimalInput(e.target.value))}
                  placeholder="Dejar vacío para usar tasa BCV"
                  className="neu-input h-11 w-full rounded-xl px-3.5 text-sm"
                />
              </div>

              {items.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Productos detectados ({items.length})
                  </p>
                  <div className="space-y-2">
                    {items.map((item, idx) => (
                      <div
                        key={idx}
                        className="neu-card-sm flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.quantity} × {item.unitPrice.toFixed(2)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                            {item.totalPrice.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="neu-btn rounded-lg p-1.5 text-slate-500 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
                className="neu-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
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
