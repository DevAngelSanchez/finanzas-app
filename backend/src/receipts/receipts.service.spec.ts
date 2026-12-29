import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContactType, Currency, RateSource, ReceiptStatus, TransactionType } from '@prisma/client';
import { promises as fs } from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { ReceiptsService } from './receipts.service';

describe('ReceiptsService', () => {
  let service: ReceiptsService;
  let prisma: {
    category: { findMany: jest.Mock };
    contact: { findMany: jest.Mock; findFirst: jest.Mock; create: jest.Mock };
    receipt: { create: jest.Mock; findFirst: jest.Mock; update: jest.Mock; findMany: jest.Mock };
  };
  let configService: { get: jest.Mock };
  let transactionsService: { resolveHistoricalConversion: jest.Mock; create: jest.Mock };

  beforeEach(() => {
    prisma = {
      category: { findMany: jest.fn() },
      contact: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
      receipt: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
    };
    configService = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'GEMINI_API_KEY') return 'test-gemini-key';
        if (key === 'UPLOAD_DIR') return './uploads';
        if (key === 'GEMINI_MODEL') return 'gemini-3.5-flash-lite';
        return fallback;
      }),
    };
    transactionsService = {
      resolveHistoricalConversion: jest.fn(),
      create: jest.fn(),
    };

    jest.spyOn(fs, 'mkdir').mockResolvedValue(undefined);
    jest.spyOn(fs, 'writeFile').mockResolvedValue(undefined);

    service = new ReceiptsService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
      transactionsService as unknown as TransactionsService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects unsupported file mime types', async () => {
    await expect(
      service.scanReceipt('u-1', {
        originalname: 'doc.txt',
        mimetype: 'text/plain',
        buffer: Buffer.from('hello'),
        size: 5,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws ServiceUnavailableException when GEMINI_API_KEY is missing', async () => {
    configService.get.mockImplementation((key: string) => (key === 'GEMINI_API_KEY' ? '' : './uploads'));

    await expect(
      service.scanReceipt('u-1', {
        originalname: 'recibo.jpg',
        mimetype: 'image/jpeg',
        buffer: Buffer.from('fake-image'),
        size: 10,
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('extracts receipt data with Gemini, matches existing contact/category, and computes BCV preview', async () => {
    prisma.category.findMany.mockResolvedValue([
      { id: 'cat-food', name: 'Alimentación', type: 'EXPENSE' },
    ]);
    prisma.contact.findMany.mockResolvedValue([
      { id: 'con-farma', name: 'Farmatodo', type: ContactType.COMPANY },
    ]);
    prisma.receipt.create.mockResolvedValue({
      id: 'rec-1',
      fileUrl: 'abc.jpg',
      mimeType: 'image/jpeg',
      status: ReceiptStatus.PENDING_REVIEW,
      aiConfidence: '0.94',
    });
    transactionsService.resolveHistoricalConversion.mockResolvedValue({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 12.5,
      amountVes: 625,
    });

    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    type: 'EXPENSE',
                    merchantName: 'Farmatodo',
                    merchantType: 'COMPANY',
                    amount: 12.5,
                    currency: 'USD',
                    transactionDate: '2026-12-28',
                    description: 'Compra en Farmatodo',
                    suggestedCategoryName: 'Alimentación',
                    confidence: 0.94,
                    items: [{ name: 'Agua mineral', quantity: 2, unitPrice: 1.25, totalPrice: 2.5 }],
                  }),
                },
              ],
            },
          },
        ],
      }),
    } as Response);

    const res = await service.scanReceipt('u-1', {
      originalname: 'ticket.jpg',
      mimetype: 'image/jpeg',
      buffer: Buffer.from('fake-img'),
      size: 8,
    });

    expect(res.matchedContactId).toBe('con-farma');
    expect(res.matchedCategoryId).toBe('cat-food');
    expect(res.extracted.items).toHaveLength(1);
    expect(res.conversionPreview?.amountVes).toBe(625);
  });

  it('confirms a receipt, auto-creates missing contact, and saves AI transaction', async () => {
    prisma.receipt.findFirst.mockResolvedValue({ id: 'rec-1', userId: 'u-1', transaction: null });
    prisma.contact.findFirst.mockResolvedValue(null);
    prisma.contact.create.mockResolvedValue({ id: 'con-new', name: 'Panadería Central' });
    transactionsService.create.mockResolvedValue({ id: 'tx-ai-1', createdViaAi: true });
    prisma.receipt.update.mockResolvedValue({ id: 'rec-1', status: ReceiptStatus.CONFIRMED });

    const tx = await service.confirmReceipt('u-1', 'rec-1', {
      type: TransactionType.EXPENSE,
      originalAmount: 5,
      originalCurrency: Currency.USD,
      newContactName: 'Panadería Central',
      createContactIfMissing: true,
    });

    expect(prisma.contact.create).toHaveBeenCalledTimes(1);
    expect(transactionsService.create).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({
        contactId: 'con-new',
        receiptId: 'rec-1',
        createdViaAi: true,
      }),
    );
    expect(prisma.receipt.update).toHaveBeenCalledWith({
      where: { id: 'rec-1' },
      data: { status: ReceiptStatus.CONFIRMED },
    });
    expect(tx.id).toBe('tx-ai-1');
  });
});
