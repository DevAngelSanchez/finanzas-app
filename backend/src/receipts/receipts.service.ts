import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CategoryType, ContactType, Currency, Prisma, ReceiptStatus, TransactionType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { extname, join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { ConfirmReceiptDto } from './dto/confirm-receipt.dto';

export interface UploadedReceiptFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface ExtractedReceiptItem {
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ExtractedReceiptData {
  type: TransactionType;
  merchantName: string | null;
  merchantType: ContactType;
  amount: number;
  currency: Currency;
  transactionDate: string;
  description: string;
  reference: string | null;
  counterpartyDocumentId: string | null;
  counterpartyPhone: string | null;
  originBankCode: string | null;
  originAccountLast4: string | null;
  suggestedCategoryName: string | null;
  confidence: number;
  items: ExtractedReceiptItem[];
}

const DEFAULT_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

function onlyDigits(val?: string | null): string {
  return (val ?? '').replace(/\D/g, '');
}

@Injectable()
export class ReceiptsService {
  private readonly logger = new Logger(ReceiptsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly transactionsService: TransactionsService,
  ) {}

  async scanReceipt(userId: string, file: UploadedReceiptFile) {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Debes subir una imagen de recibo o factura.');
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Formato no soportado. Usa JPG, PNG o WEBP.');
    }

    const apiKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      this.logger.error('GEMINI_API_KEY no está configurada en el servidor.');
      throw new ServiceUnavailableException(
        'El escáner inteligente no está disponible en este momento. Puedes registrar el movimiento manualmente.',
      );
    }

    const fileUrl = await this.saveFileLocally(file);

    const [categories, contacts, accounts] = await Promise.all([
      this.prisma.category.findMany({
        where: { userId },
        select: { id: true, name: true, type: true },
      }),
      this.prisma.contact.findMany({
        where: { userId },
        select: { id: true, name: true, type: true, documentId: true, phone: true },
      }),
      this.prisma.account.findMany({
        where: { userId, isActive: true },
        select: { id: true, name: true, currency: true, bankCode: true, accountLast4: true },
      }),
    ]);

    let extracted: ExtractedReceiptData;
    try {
      extracted = await this.analyzeWithGemini(apiKey, file, categories.map((c) => c.name));
    } catch (error) {
      await this.prisma.receipt.create({
        data: {
          userId,
          fileUrl,
          mimeType: file.mimetype,
          status: ReceiptStatus.FAILED,
          aiRawResponse: {
            error: error instanceof Error ? error.message : 'Error analizando imagen',
          },
        },
      });
      throw error;
    }

    const receipt = await this.prisma.receipt.create({
      data: {
        userId,
        fileUrl,
        mimeType: file.mimetype,
        aiRawResponse: extracted as unknown as Prisma.InputJsonValue,
        aiConfidence: extracted.confidence,
        status: ReceiptStatus.PENDING_REVIEW,
      },
    });

    // Smart contact matching: 1) Cédula/RIF, 2) Teléfono, 3) Nombre
    const extractedDocDigits = onlyDigits(extracted.counterpartyDocumentId);
    const extractedPhoneDigits = onlyDigits(extracted.counterpartyPhone).slice(-10);

    const matchedContact =
      (extractedDocDigits.length >= 5
        ? contacts.find((c) => onlyDigits(c.documentId) === extractedDocDigits)
        : undefined) ??
      (extractedPhoneDigits.length >= 7
        ? contacts.find((c) => onlyDigits(c.phone).slice(-10) === extractedPhoneDigits)
        : undefined) ??
      (extracted.merchantName
        ? contacts.find(
            (c) => c.name.trim().toLowerCase() === extracted.merchantName!.trim().toLowerCase(),
          )
        : undefined);

    // Smart account matching: 1) bankCode + last4, 2) last4, 3) bankCode
    const matchedAccount =
      (extracted.originBankCode && extracted.originAccountLast4
        ? accounts.find(
            (a) =>
              a.bankCode === extracted.originBankCode &&
              a.accountLast4 === extracted.originAccountLast4,
          )
        : undefined) ??
      (extracted.originAccountLast4
        ? accounts.find((a) => a.accountLast4 === extracted.originAccountLast4)
        : undefined) ??
      (extracted.originBankCode
        ? accounts.find((a) => a.bankCode === extracted.originBankCode)
        : undefined);

    const matchedCategory = extracted.suggestedCategoryName
      ? categories.find(
          (c) =>
            c.name.trim().toLowerCase() === extracted.suggestedCategoryName!.trim().toLowerCase() &&
            c.type === (extracted.type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE'),
        )
      : undefined;

    let conversionPreview: {
      exchangeRateUsed: number;
      rateSource: string;
      amountUsd: number;
      amountVes: number;
    } | null = null;

    if (extracted.amount > 0) {
      try {
        conversionPreview = await this.transactionsService.resolveHistoricalConversion(
          extracted.amount,
          extracted.currency,
          new Date(`${extracted.transactionDate}T12:00:00.000Z`),
        );
      } catch {
        conversionPreview = null;
      }
    }

    return {
      receipt: {
        id: receipt.id,
        fileUrl: receipt.fileUrl,
        mimeType: receipt.mimeType,
        status: receipt.status,
        aiConfidence: Number(receipt.aiConfidence ?? 0),
      },
      extracted,
      matchedAccountId: matchedAccount?.id ?? null,
      matchedContactId: matchedContact?.id ?? null,
      matchedCategoryId: matchedCategory?.id ?? null,
      conversionPreview,
    };
  }

  async confirmReceipt(userId: string, receiptId: string, dto: ConfirmReceiptDto) {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, userId },
      include: { transaction: true },
    });

    if (!receipt) {
      throw new NotFoundException('Recibo no encontrado.');
    }

    if (receipt.transaction) {
      throw new BadRequestException('Este recibo ya fue guardado como movimiento.');
    }

    let contactId = dto.contactId;

    if (!contactId && dto.createContactIfMissing && dto.newContactName?.trim()) {
      const normalized = dto.newContactName.trim();
      const existing = await this.prisma.contact.findFirst({
        where: {
          userId,
          name: { equals: normalized, mode: 'insensitive' },
        },
      });

      if (existing) {
        contactId = existing.id;
        // Enrich missing phone/documentId if extracted from Pago Móvil
        const patch: Record<string, string> = {};
        if (!existing.phone && dto.newContactPhone?.trim()) {
          patch.phone = dto.newContactPhone.trim();
        }
        if (!existing.documentId && dto.newContactDocumentId?.trim()) {
          patch.documentId = dto.newContactDocumentId.trim();
        }
        if (Object.keys(patch).length > 0) {
          await this.prisma.contact.update({ where: { id: existing.id }, data: patch });
        }
      } else {
        const createdContact = await this.prisma.contact.create({
          data: {
            userId,
            name: normalized,
            type: dto.newContactType ?? ContactType.PERSON,
            phone: dto.newContactPhone?.trim() || null,
            documentId: dto.newContactDocumentId?.trim() || null,
          },
        });
        contactId = createdContact.id;
      }
    }

    const transaction = await this.transactionsService.create(userId, {
      type: dto.type,
      originalAmount: dto.originalAmount,
      originalCurrency: dto.originalCurrency,
      transactionDate: dto.transactionDate,
      description: dto.description,
      reference: dto.reference,
      manualRate: dto.manualRate,
      rateSource: dto.rateSource,
      accountId: dto.accountId,
      categoryId: dto.categoryId,
      categoryIds: dto.categoryIds,
      contactId,
      receiptId: receipt.id,
      createdViaAi: true,
      items: dto.items,
    });

    const fee = Math.round((dto.feeAmount ?? 0) * 100) / 100;
    if (fee > 0) {
      let feeCategory = await this.prisma.category.findFirst({
        where: {
          userId,
          type: CategoryType.EXPENSE,
          name: { equals: 'Comisiones', mode: 'insensitive' },
        },
      });

      if (!feeCategory) {
        feeCategory = await this.prisma.category.create({
          data: {
            userId,
            name: 'Comisiones',
            type: CategoryType.EXPENSE,
            color: '#64748b',
          },
        });
      }

      await this.transactionsService.create(userId, {
        type: TransactionType.EXPENSE,
        originalAmount: fee,
        originalCurrency: dto.originalCurrency,
        transactionDate: dto.transactionDate,
        description: `Comisión bancaria — ${dto.description?.trim() || 'Comprobante escaneado'}`,
        reference: dto.reference,
        manualRate: dto.manualRate,
        rateSource: dto.rateSource,
        accountId: dto.accountId,
        categoryId: feeCategory.id,
      });
    }

    await this.prisma.receipt.update({
      where: { id: receipt.id },
      data: { status: ReceiptStatus.CONFIRMED },
    });

    return transaction;
  }

  async uploadReceiptOnly(userId: string, file: UploadedReceiptFile) {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Debes subir una imagen de comprobante.');
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Formato no soportado. Usa JPG, PNG o WEBP.');
    }

    const fileUrl = await this.saveFileLocally(file);
    const receipt = await this.prisma.receipt.create({
      data: {
        userId,
        fileUrl,
        mimeType: file.mimetype,
        status: ReceiptStatus.CONFIRMED,
      },
    });

    return {
      id: receipt.id,
      fileUrl: receipt.fileUrl,
      mimeType: receipt.mimeType,
    };
  }

  async findAll(userId: string) {
    const rows = await this.prisma.receipt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return rows.map((r) => ({
      ...r,
      aiConfidence: r.aiConfidence ? Number(r.aiConfidence) : null,
    }));
  }

  async getReceiptFile(userId: string, receiptId: string) {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, userId },
    });

    if (!receipt) {
      throw new NotFoundException('Recibo no encontrado.');
    }

    const uploadDir = this.configService.get<string>('UPLOAD_DIR', './uploads');
    const fullPath = join(uploadDir, receipt.fileUrl);

    return {
      fullPath,
      mimeType: receipt.mimeType,
    };
  }

  private async saveFileLocally(file: UploadedReceiptFile): Promise<string> {
    const uploadDir = this.configService.get<string>('UPLOAD_DIR', './uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    const ext = extname(file.originalname || '') || '.jpg';
    const fileName = `${randomUUID()}${ext}`;
    await fs.writeFile(join(uploadDir, fileName), file.buffer);
    return fileName;
  }

  private getModelChain(): string[] {
    const primary = this.configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite')?.trim();
    const extraRaw = this.configService.get<string>('GEMINI_FALLBACK_MODELS', '');
    const extra = extraRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const candidates = [primary, ...extra, ...DEFAULT_FALLBACK_MODELS].filter(Boolean) as string[];
    return Array.from(new Set(candidates));
  }

  private async analyzeWithGemini(
    apiKey: string,
    file: UploadedReceiptFile,
    userCategoryNames: string[],
  ): Promise<ExtractedReceiptData> {
    const models = this.getModelChain();
    const todayStr = new Date().toISOString().slice(0, 10);
    const categoriesList = userCategoryNames.length
      ? userCategoryNames.join(', ')
      : 'Alimentación, Transporte, Servicios, Salud, Hogar, Otros Gastos, Salario, Otros Ingresos';

    const prompt = [
      'Analiza esta imagen de factura, ticket de compra, recibo o comprobante bancario (especialmente de Venezuela: Pago Móvil BDV, Banesco, Mercantil, Bancamiga, Provincial, BNC, transferencias en Bs./VES, Zelle o Binance en USD/USDT/EUR).',
      'Extrae todos los datos financieros posibles y responde ÚNICAMENTE con un JSON válido con esta estructura exacta:',
      '{',
      '  "type": "EXPENSE" o "INCOME" (si es un comprobante de Pago Móvil o transferencia enviada por el usuario —donde hay Origen y Destino— o una compra/factura, usa "EXPENSE"; si claramente indica dinero recibido/abonado a favor del usuario, usa "INCOME"),',
      '  "merchantName": "nombre del comercio, empresa o persona destinataria/remitente (o null si no aparece el nombre)",',
      '  "merchantType": "PERSON" si es un Pago Móvil a persona natural con cédula V-/E- o teléfono personal, o "COMPANY" si es comercio/empresa,',
      '  "amount": numero positivo del total pagado/recibido (en formato estándar con punto decimal, ej. 5010.00 para "5.010,00 Bs"),',
      '  "currency": "USD" | "VES" | "USDT" | "EUR" (si dice Bs, BsS, Bs.D o VES usa "VES"; si dice $ o USD usa "USD"),',
      `  "transactionDate": "YYYY-MM-DD" (convierte fechas DD/MM/YYYY a YYYY-MM-DD; si no es legible usa "${todayStr}"),`,
      '  "description": "usa el Concepto del pago si existe (ej. pago agua), o un resumen breve y claro en español",',
      '  "reference": "número de operación o referencia bancaria (ej. 008544756598) o null si no aplica",',
      '  "counterpartyDocumentId": "cédula o RIF de identificación del destinatario/comercio (ej. 5184158 o V-5184158 o J-12345678-9) o null",',
      '  "counterpartyPhone": "teléfono destino/origen de Pago Móvil (ej. 04123515211) o null",',
      '  "originBankCode": "código bancario de 4 dígitos de la cuenta origen (ej. 0102 de 0102****9385 o PagomóvilBDV=0102, Banesco=0134, Mercantil=0105, Provincial=0108, BNC=0191, Bancamiga=0172) o null",',
      '  "originAccountLast4": "últimos 4 dígitos de la cuenta origen (ej. 9385 de 0102****9385) o null",',
      `  "suggestedCategoryName": "elige la categoría más adecuada de esta lista: [${categoriesList}] (o null)",`,
      '  "confidence": numero entre 0 y 1 indicando tu nivel de certeza,',
      '  "items": [ { "name": "producto", "quantity": 1, "unitPrice": 1.0, "totalPrice": 1.0 } ] (arreglo vacío si no hay lista de productos)',
      '}',
    ].join('\n');

    const requestBody = JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: file.mimetype,
                data: file.buffer.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });

    let lastStatus = 0;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(25000),
          body: requestBody,
        });

        if (!response.ok) {
          lastStatus = response.status;
          const errorText = await response.text().catch(() => '');
          this.logger.warn(
            `Gemini model "${model}" failed with HTTP ${response.status}: ${errorText.slice(0, 300)}`,
          );

          // Retry next fallback model on transient overload (503/429/500) or model not found (404)
          if ([404, 429, 500, 502, 503, 504].includes(response.status) && i < models.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 600));
            continue;
          }

          break;
        }

        const payload = (await response.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          this.logger.warn(`Gemini model "${model}" returned empty candidates.`);
          if (i < models.length - 1) continue;
          throw new BadRequestException(
            'No pudimos leer datos claros en esta imagen. Intenta con una foto más nítida o registra el movimiento manualmente.',
          );
        }

        let parsed: Record<string, unknown>;
        try {
          const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
          parsed = JSON.parse(cleaned);
        } catch {
          this.logger.warn(`Gemini model "${model}" returned non-JSON text.`);
          if (i < models.length - 1) continue;
          throw new BadRequestException(
            'No pudimos interpretar los datos del recibo. Intenta con otra imagen o regístralo manualmente.',
          );
        }

        return this.normalizeExtractedData(parsed, todayStr);
      } catch (err) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        this.logger.warn(
          `Gemini model "${model}" request failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        if (i < models.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
      }
    }

    if ([429, 500, 502, 503, 504].includes(lastStatus)) {
      throw new ServiceUnavailableException(
        'El servicio de lectura inteligente está temporalmente ocupado. Intenta nuevamente en unos segundos o registra el movimiento manualmente.',
      );
    }

    throw new BadRequestException(
      'No se pudo analizar la imagen en este momento. Intenta nuevamente o registra el movimiento manualmente.',
    );
  }

  private normalizeExtractedData(
    raw: Record<string, unknown>,
    fallbackDate: string,
  ): ExtractedReceiptData {
    const validCurrencies: Currency[] = [Currency.USD, Currency.VES, Currency.USDT, Currency.EUR];
    const currency = validCurrencies.includes(raw.currency as Currency)
      ? (raw.currency as Currency)
      : Currency.USD;

    const type =
      raw.type === TransactionType.INCOME ? TransactionType.INCOME : TransactionType.EXPENSE;

    const merchantType =
      raw.merchantType === ContactType.PERSON ? ContactType.PERSON : ContactType.COMPANY;

    const amount = Number(raw.amount);
    const safeAmount = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;

    const dateStr =
      typeof raw.transactionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.transactionDate)
        ? raw.transactionDate
        : fallbackDate;

    const rawConfidence = Number(raw.confidence);
    const confidence =
      Number.isFinite(rawConfidence) && rawConfidence >= 0 && rawConfidence <= 1
        ? Math.round(rawConfidence * 1000) / 1000
        : 0.75;

    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const items: ExtractedReceiptItem[] = rawItems
      .map((item) => {
        const obj = item as Record<string, unknown>;
        const name = typeof obj.name === 'string' ? obj.name.trim() : '';
        const quantity = Number(obj.quantity) > 0 ? Number(obj.quantity) : 1;
        const unitPrice = Number(obj.unitPrice) > 0 ? Number(obj.unitPrice) : 0;
        const totalPrice =
          Number(obj.totalPrice) > 0
            ? Number(obj.totalPrice)
            : Math.round(quantity * unitPrice * 100) / 100;
        return { name, quantity, unitPrice, totalPrice };
      })
      .filter((item) => item.name.length > 0 && item.totalPrice > 0);

    const cleanString = (v: unknown): string | null =>
      typeof v === 'string' && v.trim() ? v.trim() : null;

    const originBankCodeRaw = onlyDigits(cleanString(raw.originBankCode)).slice(0, 4);
    const originLast4Raw = onlyDigits(cleanString(raw.originAccountLast4)).slice(-4);

    return {
      type,
      merchantName: cleanString(raw.merchantName),
      merchantType,
      amount: safeAmount,
      currency,
      transactionDate: dateStr,
      description: cleanString(raw.description) ?? 'Movimiento escaneado con IA',
      reference: cleanString(raw.reference),
      counterpartyDocumentId: cleanString(raw.counterpartyDocumentId),
      counterpartyPhone: cleanString(raw.counterpartyPhone),
      originBankCode: originBankCodeRaw.length === 4 ? originBankCodeRaw : null,
      originAccountLast4: originLast4Raw.length === 4 ? originLast4Raw : null,
      suggestedCategoryName: cleanString(raw.suggestedCategoryName),
      confidence,
      items,
    };
  }
}
