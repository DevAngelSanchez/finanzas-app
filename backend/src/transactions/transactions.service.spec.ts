import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Currency, RateSource, TransactionType } from '@prisma/client';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  let service: TransactionsService;
  let prisma: {
    account: {
      findMany: jest.Mock;
    };
    transaction: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      delete: jest.Mock;
    };
  };
  let exchangeRatesService: { getRateForDate: jest.Mock; getLatestRates: jest.Mock };

  beforeEach(() => {
    prisma = {
      account: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      transaction: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
        delete: jest.fn(),
      },
    };
    exchangeRatesService = {
      getRateForDate: jest.fn(),
      getLatestRates: jest.fn().mockResolvedValue({
        bcvUsd: { rate: 50 },
        bcvEur: { rate: 55 },
        usdtRef: { rate: 55 },
      }),
    };
    service = new TransactionsService(
      prisma as unknown as PrismaService,
      exchangeRatesService as unknown as ExchangeRatesService,
    );
  });

  it('anchors a USD transaction to the BCV USD rate of that day', async () => {
    exchangeRatesService.getRateForDate.mockResolvedValue(50);

    const conv = await service.resolveHistoricalConversion(
      10,
      Currency.USD,
      new Date('2026-12-28T12:00:00Z'),
    );

    expect(conv).toEqual({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 10,
      amountVes: 500,
    });
  });

  it('converts VES to USD using the BCV USD rate of that day', async () => {
    exchangeRatesService.getRateForDate.mockResolvedValue(50);

    const conv = await service.resolveHistoricalConversion(
      750,
      Currency.VES,
      new Date('2026-12-28T12:00:00Z'),
    );

    expect(conv).toEqual({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 15,
      amountVes: 750,
    });
  });

  it('converts EUR using BCV EUR for VES and BCV USD for USD consolidation', async () => {
    exchangeRatesService.getRateForDate
      .mockResolvedValueOnce(55) // EUR -> VES
      .mockResolvedValueOnce(50); // USD -> VES

    const conv = await service.resolveHistoricalConversion(
      10,
      Currency.EUR,
      new Date('2026-12-28T12:00:00Z'),
    );

    expect(conv).toEqual({
      exchangeRateUsed: 55,
      rateSource: RateSource.BCV_EUR,
      amountUsd: 11,
      amountVes: 550,
    });
  });

  it('allows overriding with a manual rate', async () => {
    const conv = await service.resolveHistoricalConversion(
      20,
      Currency.USDT,
      new Date('2026-12-28T12:00:00Z'),
      62.5,
    );

    expect(conv).toEqual({
      exchangeRateUsed: 62.5,
      rateSource: RateSource.MANUAL,
      amountUsd: 20,
      amountVes: 1250,
    });
  });

  it('throws BadRequestException when no BCV or manual rate exists', async () => {
    exchangeRatesService.getRateForDate.mockResolvedValue(null);

    await expect(
      service.resolveHistoricalConversion(10, Currency.USD, new Date('2026-12-28T12:00:00Z')),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns paginated transactions with aggregated summary', async () => {
    prisma.transaction.findMany.mockResolvedValue([
      {
        id: 'tx-1',
        type: TransactionType.EXPENSE,
        originalAmount: '10.00',
        originalCurrency: Currency.USD,
        exchangeRateUsed: '50.0000',
        rateSource: RateSource.BCV_USD,
        amountUsd: '10.00',
        amountVes: '500.00',
      },
    ]);
    prisma.transaction.count.mockResolvedValue(1);
    prisma.transaction.groupBy
      .mockResolvedValueOnce([
        {
          type: TransactionType.INCOME,
          originalCurrency: Currency.USD,
          _sum: { originalAmount: '100.00', amountUsd: '100.00', amountVes: '5000.00' },
        },
        {
          type: TransactionType.EXPENSE,
          originalCurrency: Currency.USD,
          _sum: { originalAmount: '10.00', amountUsd: '10.00', amountVes: '500.00' },
        },
      ])
      .mockResolvedValueOnce([]);

    prisma.account.findMany.mockResolvedValue([
      { currency: Currency.USD, initialBalance: '25.00' },
      { currency: Currency.VES, initialBalance: '250.00' },
    ]);

    const res = await service.findAll('u-1');

    expect(res.total).toBe(1);
    expect(res.data[0].amountUsd).toBe(10);
    expect(res.summary).toEqual({
      initialBalanceUsd: 30,
      initialBalanceVes: 1500,
      totalIncomeUsd: 100,
      totalExpenseUsd: 10,
      netUsd: 120,
      historicalNetUsd: 120,
      netUsdChange: 0,
      netUsdChangePercent: 0,
      totalIncomeVes: 5000,
      totalExpenseVes: 500,
      netVes: 6000,
      historicalNetVes: 6000,
      netVesChange: 0,
      netVesChangePercent: 0,
      currentBcvRate: 50,
      bcvChangePercent: 0,
    });
  });

  it('keeps VES balance constant when BCV rate rises and reflects lower USD value with negative % delta', async () => {
    prisma.transaction.findMany.mockResolvedValue([]);
    prisma.transaction.count.mockResolvedValue(1);
    // Income of 5,000 Bs. anchored when BCV was 50 ($100)
    prisma.transaction.groupBy
      .mockResolvedValueOnce([
        {
          type: TransactionType.INCOME,
          originalCurrency: Currency.VES,
          _sum: { originalAmount: '5000.00', amountUsd: '100.00', amountVes: '5000.00' },
        },
      ])
      .mockResolvedValueOnce([]);
    prisma.account.findMany.mockResolvedValue([]);
    // Today BCV rose to 55
    exchangeRatesService.getLatestRates.mockResolvedValue({
      bcvUsd: { rate: 55 },
      previousBcvUsd: { rate: 50 },
      bcvUsdChangePercent: 10,
      bcvEur: null,
      usdtRef: null,
    });

    const res = await service.findAll('u-1');

    expect(res.summary.netVes).toBe(5000);
    expect(res.summary.netUsd).toBe(90.91);
    expect(res.summary.netUsdChange).toBe(-9.09);
    expect(res.summary.netUsdChangePercent).toBe(-9.09);
  });

  it('throws NotFoundException when deleting a missing transaction', async () => {
    prisma.transaction.findFirst.mockResolvedValue(null);

    await expect(service.remove('u-1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('computes monthly series and category breakdown for analytics', async () => {
    const now = new Date();
    prisma.transaction.findMany.mockResolvedValue([
      {
        id: '1',
        type: TransactionType.INCOME,
        amountUsd: '200.00',
        transactionDate: now,
        categoryId: null,
        category: null,
      },
      {
        id: '2',
        type: TransactionType.EXPENSE,
        amountUsd: '60.00',
        transactionDate: now,
        categoryId: 'cat-food',
        category: { name: 'Alimentación', color: '#f97316' },
      },
      {
        id: '3',
        type: TransactionType.EXPENSE,
        amountUsd: '40.00',
        transactionDate: now,
        categoryId: 'cat-trans',
        category: { name: 'Transporte', color: '#3b82f6' },
      },
    ]);

    const res = await service.getAnalytics('u-1', 3);

    expect(res.monthlySeries).toHaveLength(3);
    expect(res.totalExpensesUsd).toBe(100);
    expect(res.expensesByCategory[0]).toEqual(
      expect.objectContaining({ name: 'Alimentación', totalUsd: 60, percentage: 60 }),
    );
    expect(res.expensesByCategory[1]).toEqual(
      expect.objectContaining({ name: 'Transporte', totalUsd: 40, percentage: 40 }),
    );
  });
});
