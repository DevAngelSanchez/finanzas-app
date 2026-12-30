import { Currency, RateSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExchangeRatesService } from './exchange-rates.service';

describe('ExchangeRatesService', () => {
  let service: ExchangeRatesService;
  let prisma: {
    exchangeRate: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      exchangeRate: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        upsert: jest.fn(),
      },
    };
    service = new ExchangeRatesService(prisma as unknown as PrismaService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns latest formatted rates for BCV USD, BCV EUR, and USDT', async () => {
    const date = new Date('2026-12-28T00:00:00.000Z');
    prisma.exchangeRate.findFirst
      .mockResolvedValueOnce({
        id: '1',
        rateDate: date,
        baseCurrency: Currency.USD,
        targetCurrency: Currency.VES,
        rate: '52.4500',
        source: RateSource.BCV_USD,
      })
      .mockResolvedValueOnce({
        id: '1-prev',
        rateDate: new Date('2026-12-27T00:00:00.000Z'),
        baseCurrency: Currency.USD,
        targetCurrency: Currency.VES,
        rate: '50.0000',
        source: RateSource.BCV_USD,
      })
      .mockResolvedValueOnce({
        id: '2',
        rateDate: date,
        baseCurrency: Currency.EUR,
        targetCurrency: Currency.VES,
        rate: '56.1000',
        source: RateSource.BCV_EUR,
      })
      .mockResolvedValueOnce(null);

    const latest = await service.getLatestRates();

    expect(latest.bcvUsd?.rate).toBe(52.45);
    expect(latest.previousBcvUsd?.rate).toBe(50);
    expect(latest.bcvUsdChangePercent).toBe(4.9);
    expect(latest.bcvEur?.rate).toBe(56.1);
    expect(latest.usdtRef).toBeNull();
  });

  it('upserts a manual exchange rate for a specific date', async () => {
    prisma.exchangeRate.upsert.mockResolvedValue({
      id: 'rate-1',
      rateDate: new Date('2026-12-28T00:00:00.000Z'),
      baseCurrency: Currency.USD,
      targetCurrency: Currency.VES,
      rate: '60.5000',
      source: RateSource.MANUAL,
    });

    const saved = await service.upsertManualRate({
      rateDate: '2026-12-28',
      baseCurrency: Currency.USD,
      rate: 60.5,
      source: RateSource.MANUAL,
    });

    expect(saved.rate).toBe(60.5);
    expect(saved.rateDate).toBe('2026-12-28');
    expect(saved.source).toBe(RateSource.MANUAL);
  });

  it('fetches and saves BCV rates from external API during syncBcvRates', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ promedio: 55.25 }),
    } as Response);

    prisma.exchangeRate.upsert.mockImplementation(async ({ create }) => ({
      id: 'synced-id',
      ...create,
    }));

    const result = await service.syncBcvRates();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.synced).toHaveLength(3);
    expect(result.errors).toHaveLength(0);
    expect(result.synced[0].rate).toBe(55.25);
  });

  it('resolves the closest rate on or before a given date', async () => {
    prisma.exchangeRate.findFirst.mockResolvedValue({ rate: '51.8000' });

    const rate = await service.getRateForDate(
      Currency.USD,
      new Date('2026-12-28T15:00:00.000Z'),
      RateSource.BCV_USD,
    );

    expect(rate).toBe(51.8);
  });
});
