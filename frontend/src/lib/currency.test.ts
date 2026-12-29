import { describe, expect, it } from 'vitest';
import type { LatestRates } from '../types';
import { estimateConversion, formatMoney } from './currency';

const mockRates: LatestRates = {
  bcvUsd: {
    id: '1',
    rateDate: '2026-12-28',
    baseCurrency: 'USD',
    targetCurrency: 'VES',
    rate: 50,
    source: 'BCV_USD',
  },
  bcvEur: {
    id: '2',
    rateDate: '2026-12-28',
    baseCurrency: 'EUR',
    targetCurrency: 'VES',
    rate: 55,
    source: 'BCV_EUR',
  },
  usdtRef: {
    id: '3',
    rateDate: '2026-12-28',
    baseCurrency: 'USDT',
    targetCurrency: 'VES',
    rate: 60,
    source: 'USDT_REF',
  },
};

describe('currency helpers', () => {
  it('estimates USD to VES using BCV USD rate', () => {
    expect(estimateConversion(10, 'USD', mockRates)).toEqual({
      usd: 10,
      ves: 500,
      rateUsed: 50,
    });
  });

  it('estimates VES to USD using BCV USD rate', () => {
    expect(estimateConversion(250, 'VES', mockRates)).toEqual({
      usd: 5,
      ves: 250,
      rateUsed: 50,
    });
  });

  it('respects manual rate override', () => {
    expect(estimateConversion(10, 'USDT', mockRates, 65)).toEqual({
      usd: 10,
      ves: 650,
      rateUsed: 65,
    });
  });

  it('formats currencies with expected symbols', () => {
    expect(formatMoney(10, 'USD')).toContain('$');
    expect(formatMoney(500, 'VES')).toContain('Bs.');
    expect(formatMoney(20, 'USDT')).toContain('USDT');
  });
});
