import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { buildTransactionsCsv } from './csv';

describe('buildTransactionsCsv', () => {
  it('generates UTF-8 BOM CSV with escaped values and anchored USD/VES columns', () => {
    const sample: Transaction[] = [
      {
        id: 'tx-1',
        type: 'EXPENSE',
        originalAmount: 10,
        originalCurrency: 'USD',
        exchangeRateUsed: 50.25,
        rateSource: 'BCV_USD',
        amountUsd: 10,
        amountVes: 502.5,
        transactionDate: '2026-12-28T12:00:00.000Z',
        description: 'Compra, pan y café',
        createdViaAi: true,
        contact: { id: 'c-1', name: 'Panadería "Central"', type: 'COMPANY' },
        category: { id: 'cat-1', name: 'Alimentación', type: 'EXPENSE' },
        account: {
          id: 'a-1',
          name: 'Efectivo USD',
          type: 'CASH',
          currency: 'USD',
          initialBalance: 0,
          isActive: true,
          createdAt: '2026-12-28',
        },
      },
    ];

    const csv = buildTransactionsCsv(sample);

    expect(csv.startsWith('\uFEFFFecha,Tipo,Descripción')).toBe(true);
    expect(csv).toContain('"Compra, pan y café"');
    expect(csv).toContain('"Panadería ""Central"""');
    expect(csv).toContain('10.00,USD,50.2500,BCV_USD,10.00,502.50,Sí');
  });
});
