import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContactType, Currency, Prisma, ReceiptStatus, TransactionType } from '@prisma/client';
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
  suggestedCategoryName: string | null;
  confidence: number;
  items: ExtractedReceiptItem[];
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
      throw new ServiceUnavailableException(
        'GEMINI_API_KEY no está configurada en backend/.env.',
      );
    }

    const fileUrl = await this.saveFileLocally(file);

    const [categories, contacts] = await Promise.all([
      this.prisma.category.findMany({ where: { userId }, select: { id: true, name: true, type: true } }),
      this.prisma.contact.findMany({ where: { userId }, select: { id: true, name: true, type: true } }),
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

    const matchedContact = extracted.merchantName
      ? contacts.find(
          (c) => c.name.trim().toLowerCase() === extracted.merchantName!.trim().toLowerCase(),
        )
      : undefined;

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
      } else {
        const createdContact = await this.prisma.contact.create({
          data: {
            userId,
            name: normalized,
            type: dto.newContactType ?? ContactType.COMPANY,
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
      manualRate: dto.manualRate,
      rateSource: dto.rateSource,
      accountId: dto.accountId,
      categoryId: dto.categoryId,
      contactId,
      receiptId: receipt.id,
      createdViaAi: true,
      items: dto.items,
    });

    await this.prisma.receipt.update({
      where: { id: receipt.id },
      data: { status: ReceiptStatus.CONFIRMED },
    });

    return transaction;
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

  private async analyzeWithGemini(
    apiKey: string,
    file: UploadedReceiptFile,
    userCategoryNames: string[],
  ): Promise<ExtractedReceiptData> {
    const model = this.configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const todayStr = new Date().toISOString().slice(0, 10);
    const categoriesList = userCategoryNames.length
      ? userCategoryNames.join(', ')
      : 'Alimentación, Transporte, Servicios, Salud, Hogar, Otros Gastos, Salario, Otros Ingresos';

    const prompt = [
      'Analiza esta imagen de factura, ticket de compra, recibo o comprobante de pago (puede ser de Venezuela en Bs./VES, USD, USDT o EUR, incluyendo Pago Móvil, Zelle o Binance).',
      'Extrae los datos financieros y responde ÚNICAMENTE con un JSON válido que siga exactamente esta estructura:',
      '{',
      '  "type": "EXPENSE" o "INCOME" (determina si el usuario pagó/compró = EXPENSE, o si recibió dinero = INCOME),',
      '  "merchantName": "nombre de la empresa, comercio o persona (o null si no se ve)",',
      '  "merchantType": "COMPANY" o "PERSON",',
      '  "amount": numero positivo del total pagado/recibido,',
      '  "currency": "USD" | "VES" | "USDT" | "EUR" (si dice Bs, BsS, Bs.D o VES usa "VES"; si dice $ o USD usa "USD"),',
      `  "transactionDate": "YYYY-MM-DD" (si no es legible usa "${todayStr}"),`,
      '  "description": "breve resumen claro del movimiento en español",',
      `  "suggestedCategoryName": "elige la categoría más adecuada de esta lista: [${categoriesList}] (o null)",`,
      '  "confidence": numero entre 0 y 1 indicando tu nivel de certeza,',
      '  "items": [ { "name": "producto", "quantity": 1, "unitPrice": 1.0, "totalPrice": 1.0 } ] (arreglo vacío si no hay lista de productos)',
      '}',
    ].join('\n');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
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
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      this.logger.error(`Gemini API error HTTP ${response.status}: ${errorText}`);
      throw new BadRequestException(
        `No se pudo analizar la imagen con Gemini (HTTP ${response.status}). Verifica tu GEMINI_API_KEY.`,
      );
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
      throw new BadRequestException('Gemini no devolvió datos legibles para esta imagen.');
    }

    let parsed: Record<string, unknown>;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      throw new BadRequestException('No se pudo interpretar la respuesta estructurada de Gemini.');
    }

    return this.normalizeExtractedData(parsed, todayStr);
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
          Number(obj.totalPrice) > 0 ? Number(obj.totalPrice) : Math.round(quantity * unitPrice * 100) / 100;
        return { name, quantity, unitPrice, totalPrice };
      })
      .filter((item) => item.name.length > 0 && item.totalPrice > 0);

    return {
      type,
      merchantName:
        typeof raw.merchantName === 'string' && raw.merchantName.trim()
          ? raw.merchantName.trim()
          : null,
      merchantType,
      amount: safeAmount,
      currency,
      transactionDate: dateStr,
      description:
        typeof raw.description === 'string' && raw.description.trim()
          ? raw.description.trim()
          : 'Movimiento escaneado con IA',
      suggestedCategoryName:
        typeof raw.suggestedCategoryName === 'string' && raw.suggestedCategoryName.trim()
          ? raw.suggestedCategoryName.trim()
          : null,
      confidence,
      items,
    };
  }
}
