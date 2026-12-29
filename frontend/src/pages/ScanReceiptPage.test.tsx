import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ScanReceiptPage from './ScanReceiptPage';

describe('ScanReceiptPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      writable: true,
      value: vi.fn(() => 'blob:mock-preview'),
    });
  });

  it('uploads an image and renders extracted AI draft with products', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/accounts')) {
        return { ok: true, status: 200, json: async () => [] } as Response;
      }
      if (url.endsWith('/categories')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: 'cat-1', name: 'Alimentación', type: 'EXPENSE' }],
        } as Response;
      }
      if (url.endsWith('/contacts')) {
        return { ok: true, status: 200, json: async () => [] } as Response;
      }
      if (url.endsWith('/exchange-rates/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            bcvUsd: { id: '1', rateDate: '2026-12-28', baseCurrency: 'USD', targetCurrency: 'VES', rate: 50, source: 'BCV_USD' },
            bcvEur: null,
            usdtRef: null,
          }),
        } as Response;
      }
      if (url.endsWith('/receipts/scan')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            receipt: { id: 'rec-1', fileUrl: 'x.jpg', mimeType: 'image/jpeg', status: 'PENDING_REVIEW', aiConfidence: 0.92 },
            extracted: {
              type: 'EXPENSE',
              merchantName: 'Farmatodo',
              merchantType: 'COMPANY',
              amount: 15,
              currency: 'USD',
              transactionDate: '2026-12-28',
              description: 'Compra Farmatodo',
              suggestedCategoryName: 'Alimentación',
              confidence: 0.92,
              items: [{ name: 'Vitamina C', quantity: 1, unitPrice: 15, totalPrice: 15 }],
            },
            matchedContactId: null,
            matchedCategoryId: 'cat-1',
            conversionPreview: { exchangeRateUsed: 50, rateSource: 'BCV_USD', amountUsd: 15, amountVes: 750 },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ScanReceiptPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const input = screen.getByTestId('receipt-file-input');
    const file = new File(['dummy'], 'recibo.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Confianza IA: 92%')).toBeInTheDocument();
      expect(screen.getByText('Vitamina C')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Compra Farmatodo')).toBeInTheDocument();
    });
  });
});
