import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Hash,
  Image,
  Loader2,
  Phone,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest, apiUpload } from '../lib/api';
import { estimateConversion, formatMoney } from '../lib/currency';
import { formatNumberForInput, parseDecimal, sanitizeDecimalInput } from '../lib/number';
import {
  invalidateAfterCategoryChange,
  invalidateAfterContactChange,
  invalidateAfterTransactionChange,
  useAccountsQuery,
  useCategoriesQuery,
  useContactsQuery,
  useLatestRatesQuery,
} from '../lib/queries';
import { findBankByCode } from '../lib/venezuelanBanks';
import type {
  ContactType,
  Currency,
  ExtractedReceiptItem,
  ScanReceiptResponse,
  TransactionType,
} from '../types';

const CURRENCIES: Currency[] = ['VES', 'USD', 'USDT', 'EUR'];

type FeeMode = 'none' | 'pago_movil' | 'percent' | 'fixed';

export default function ScanReceiptPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: accounts = [] } = useAccountsQuery();
  const { data: categories = [] } = useCategoriesQuery();
  const { data: contacts = [] } = useContactsQuery();
  const { data: rates = null } = useLatestRatesQuery();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const [scanResult, setScanResult] = useState<ScanReceiptResponse | null>(null);

  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('VES');
  const [transactionDate, setTransactionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [contactId, setContactId] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactType, setNewContactType] = useState<ContactType>('PERSON');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactDocumentId, setNewContactDocumentId] = useState('');
  const [createContactIfMissing, setCreateContactIfMissing] = useState(false);
  const [manualRate, setManualRate] = useState('');
  const [items, setItems] = useState<ExtractedReceiptItem[]>([]);
  const [feeMode, setFeeMode] = useState<FeeMode>('none');
  const [customFeePercent, setCustomFeePercent] = useState('0,3');
  const [fixedFeeAmount, setFixedFeeAmount] = useState('');

  const parsedAmountNum = parseDecimal(amount);
  const validAmountNum = Number.isFinite(parsedAmountNum) && parsedAmountNum > 0 ? parsedAmountNum : 0;

  const computedFee = useMemo(() => {
    if (type !== 'EXPENSE' || validAmountNum <= 0) return 0;
    if (feeMode === 'pago_movil') {
      return Math.round(validAmountNum * 0.003 * 100) / 100;
    }
    if (feeMode === 'percent') {
      const pct = parseDecimal(customFeePercent);
      if (!Number.isFinite(pct) || pct <= 0) return 0;
      return Math.round(validAmountNum * (pct / 100) * 100) / 100;
    }
    if (feeMode === 'fixed') {
      const fix = parseDecimal(fixedFeeAmount);
      return Number.isFinite(fix) && fix > 0 ? Math.round(fix * 100) / 100 : 0;
    }
    return 0;
  }, [type, validAmountNum, feeMode, customFeePercent, fixedFeeAmount]);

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
      setAmount(res.extracted.amount ? formatNumberForInput(res.extracted.amount) : '');
      setCurrency(res.extracted.currency);
      setFeeMode('none');
      setFixedFeeAmount('');
      setTransactionDate(res.extracted.transactionDate);
      setDescription(res.extracted.description);
      setReference(res.extracted.reference ?? '');
      setCategoryId(res.matchedCategoryId ?? '');
      setContactId(res.matchedContactId ?? '');

      // Auto-select matched account, or fallback to first account with same currency
      const fallbackAccount = accounts.find((a) => a.currency === res.extracted.currency);
      setAccountId(res.matchedAccountId ?? fallbackAccount?.id ?? '');

      setNewContactName(res.extracted.merchantName ?? '');
      setNewContactType(res.extracted.merchantType);
      setNewContactPhone(res.extracted.counterpartyPhone ?? '');
      setNewContactDocumentId(res.extracted.counterpartyDocumentId ?? '');
      setCreateContactIfMissing(
        !res.matchedContactId &&
          Boolean(
            res.extracted.merchantName ||
              res.extracted.counterpartyPhone ||
              res.extracted.counterpartyDocumentId,
          ),
      );
      setItems(res.extracted.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos analizar esta imagen en este momento. Intenta de nuevo o registra el movimiento manualmente.',
      );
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
    const willCreateContact = !contactId && createContactIfMissing && Boolean(newContactName.trim());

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
          reference: reference.trim() || undefined,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          contactId: contactId || undefined,
          newContactName: willCreateContact ? newContactName.trim() : undefined,
          newContactType,
          newContactPhone: willCreateContact ? newContactPhone.trim() || undefined : undefined,
          newContactDocumentId: willCreateContact
            ? newContactDocumentId.trim() || undefined
            : undefined,
          createContactIfMissing: willCreateContact,
          feeAmount: computedFee > 0 ? computedFee : undefined,
          manualRate:
            parsedManualRate && Number.isFinite(parsedManualRate) ? parsedManualRate : undefined,
          items,
        }),
      });
      await invalidateAfterTransactionChange(queryClient);
      if (willCreateContact) {
        await invalidateAfterContactChange(queryClient);
      }
      if (computedFee > 0) {
        await invalidateAfterCategoryChange(queryClient);
      }
      toast.success(
        computedFee > 0
          ? 'Movimiento y comisión bancaria guardados con éxito.'
          : 'Movimiento guardado desde el comprobante.',
      );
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

  const detectedBank = findBankByCode(scanResult?.extracted.originBankCode);

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">
          Escáner Inteligente de Comprobantes
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sube una captura de Pago Móvil, transferencia o factura. Detectamos monto, referencia, cuenta y contacto automáticamente.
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
              Leyendo comprobante...
            </p>
            <p className="text-xs text-slate-500">Extrayendo monto, referencia, cuenta y contacto</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Upload + Receipt Preview */}
        <section
          className={`neu-card space-y-4 rounded-3xl p-5 ${!previewUrl ? 'hidden md:block' : ''}`}
        >
          <label className="neu-inset hidden cursor-pointer flex-col items-center justify-center rounded-2xl px-6 py-8 text-center transition md:flex">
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
                  Leyendo comprobante con IA...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Detectando monto, referencia, cuenta origen, contacto y concepto.
                </p>
              </>
            ) : (
              <>
                <div className="neu-card-sm flex h-12 w-12 items-center justify-center rounded-2xl text-slate-700 dark:text-slate-200">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-white">
                  Haz clic para subir un Pago Móvil o factura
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
                className="max-h-56 w-full rounded-xl object-contain md:max-h-[460px]"
              />
            </div>
          )}
        </section>

        {/* Right: Streamlined Review & Confirm Form */}
        <section className="neu-card rounded-3xl p-5">
          {!scanResult ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center text-center text-slate-400 md:min-h-[300px]">
              <div className="neu-inset flex h-14 w-14 items-center justify-center rounded-2xl">
                <Camera className="h-6 w-6 text-slate-500" />
              </div>
              <p className="mt-4 max-w-xs text-sm text-slate-500 dark:text-slate-400">
                Sube una captura de Pago Móvil o factura para revisar y guardar tu movimiento en segundos.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Top Bar: Type Toggle + Confidence */}
              <div className="flex flex-wrap items-center justify-between gap-2">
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

              {/* Auto-detected Pago Móvil Metadata Chips */}
              {(scanResult.extracted.reference ||
                scanResult.extracted.counterpartyDocumentId ||
                scanResult.extracted.counterpartyPhone ||
                detectedBank ||
                scanResult.extracted.originAccountLast4) && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {scanResult.extracted.reference && (
                    <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                      <Hash className="h-3 w-3" />
                      Ref. {scanResult.extracted.reference}
                    </span>
                  )}
                  {(detectedBank || scanResult.extracted.originAccountLast4) && (
                    <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                      <Wallet className="h-3 w-3" />
                      {detectedBank?.shortName || scanResult.extracted.originBankCode}
                      {scanResult.extracted.originAccountLast4
                        ? ` ****${scanResult.extracted.originAccountLast4}`
                        : ''}
                    </span>
                  )}
                  {scanResult.extracted.counterpartyDocumentId && (
                    <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                      <UserCheck className="h-3 w-3" />
                      CI {scanResult.extracted.counterpartyDocumentId}
                    </span>
                  )}
                  {scanResult.extracted.counterpartyPhone && (
                    <span className="neu-inset-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-slate-600 dark:text-slate-300">
                      <Phone className="h-3 w-3" />
                      {scanResult.extracted.counterpartyPhone}
                    </span>
                  )}
                </div>
              )}

              {/* Hero Amount + Currency Pills */}
              <div className="neu-inset space-y-3 rounded-2xl p-4">
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold text-slate-400">
                    {currency === 'VES' ? 'Bs.' : currency === 'EUR' ? '€' : '$'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={amount}
                    onChange={(e) => setAmount(sanitizeDecimalInput(e.target.value))}
                    placeholder="0,00"
                    className="tabular-nums w-full bg-transparent text-3xl font-bold text-slate-900 outline-none dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {CURRENCIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrency(c)}
                      className={`min-h-[36px] rounded-xl text-xs font-bold transition ${
                        currency === c
                          ? 'neu-card-sm text-slate-900 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {conversion && (
                  <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    Anclado:{' '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {formatMoney(conversion.usd, 'USD')}
                    </strong>{' '}
                    · {formatMoney(conversion.ves, 'VES')} (Tasa {conversion.rateUsed.toFixed(2)})
                  </p>
                )}
              </div>

              {/* Concept / Description */}
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Concepto o descripción..."
                className="neu-input h-11 w-full rounded-xl px-3.5 text-base"
              />

              {/* Account + Contact Row */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Cuenta</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="neu-input h-11 w-full rounded-xl px-3 text-sm"
                  >
                    <option value="">Sin cuenta</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.accountLast4 ? ` (****${a.accountLast4})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-500">Contacto</label>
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
                </div>
              </div>

              {/* Quick Create Contact (only when unmatched) */}
              {!contactId &&
                (newContactName || newContactPhone || newContactDocumentId || createContactIfMissing) && (
                  <div className="neu-inset-sm space-y-2.5 rounded-2xl p-3.5">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={createContactIfMissing}
                        onChange={(e) => setCreateContactIfMissing(e.target.checked)}
                      />
                      Guardar nuevo contacto con los datos del comprobante
                    </label>

                    {createContactIfMissing && (
                      <div className="space-y-2">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            value={newContactName}
                            onChange={(e) => setNewContactName(e.target.value)}
                            placeholder="Nombre (ej. Pedro Sanchez)"
                            className="neu-input h-10 rounded-xl px-3 text-sm sm:col-span-2"
                          />
                          <select
                            value={newContactType}
                            onChange={(e) => setNewContactType(e.target.value as ContactType)}
                            className="neu-input h-10 rounded-xl px-2.5 text-sm"
                          >
                            <option value="PERSON">Persona</option>
                            <option value="COMPANY">Empresa</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newContactDocumentId}
                            onChange={(e) => setNewContactDocumentId(e.target.value)}
                            placeholder="Cédula / RIF"
                            className="neu-input h-9 rounded-xl px-3 text-xs"
                          />
                          <input
                            type="text"
                            value={newContactPhone}
                            onChange={(e) => setNewContactPhone(e.target.value)}
                            placeholder="Teléfono"
                            className="neu-input h-9 rounded-xl px-3 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* 1-Tap Category Chips */}
              {filteredCategories.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-500">Categoría</label>
                  <div className="flex flex-wrap gap-2">
                    {filteredCategories.map((c) => {
                      const active = categoryId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCategoryId(active ? '' : c.id)}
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
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bank Fee Presets (for Pago Móvil / transfers) */}
              {type === 'EXPENSE' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-500">Comisión bancaria</label>
                    {computedFee > 0 && (
                      <span className="tabular-nums text-xs font-bold text-rose-600 dark:text-rose-400">
                        +{formatMoney(computedFee, currency)} (gasto)
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'none' as const, label: '0%' },
                      { id: 'pago_movil' as const, label: '0,3% PM' },
                      { id: 'percent' as const, label: 'Otro %' },
                      { id: 'fixed' as const, label: 'Fijo' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFeeMode(opt.id)}
                        className={`min-h-[36px] rounded-xl px-2 text-xs font-semibold transition ${
                          feeMode === opt.id
                            ? 'neu-inset text-slate-900 dark:text-white'
                            : 'neu-btn text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {feeMode === 'percent' && (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={customFeePercent}
                      onChange={(e) => setCustomFeePercent(sanitizeDecimalInput(e.target.value))}
                      placeholder="Porcentaje (ej. 0,5)"
                      className="neu-input h-10 w-full rounded-xl px-3 text-sm"
                    />
                  )}

                  {feeMode === 'fixed' && (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={fixedFeeAmount}
                      onChange={(e) => setFixedFeeAmount(sanitizeDecimalInput(e.target.value))}
                      placeholder={`Comisión fija en ${currency}`}
                      className="neu-input h-10 w-full rounded-xl px-3 text-sm"
                    />
                  )}

                  {computedFee > 0 && (
                    <p className="tabular-nums text-[11px] text-slate-500">
                      Total a descontar de la cuenta:{' '}
                      <strong className="text-slate-800 dark:text-slate-100">
                        {formatMoney(validAmountNum + computedFee, currency)}
                      </strong>{' '}
                      (la comisión se registra aparte en Comisiones).
                    </p>
                  )}
                </div>
              )}

              {/* Collapsible Extra Details: Date, Reference, Manual Rate */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowMoreDetails((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                >
                  {showMoreDetails ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Fecha, referencia y tasa manual
                </button>

                {showMoreDetails && (
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Fecha</label>
                      <input
                        type="date"
                        required
                        value={transactionDate}
                        onChange={(e) => setTransactionDate(e.target.value)}
                        className="neu-input h-10 w-full rounded-xl px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Referencia</label>
                      <input
                        type="text"
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="Nro. operación"
                        className="neu-input h-10 w-full rounded-xl px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Tasa manual</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualRate}
                        onChange={(e) => setManualRate(sanitizeDecimalInput(e.target.value))}
                        placeholder="Auto BCV"
                        className="neu-input h-10 w-full rounded-xl px-3 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Extracted Products (for supermarket/store receipts) */}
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
