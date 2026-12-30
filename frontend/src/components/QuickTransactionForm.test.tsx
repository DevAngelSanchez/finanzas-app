import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import QuickTransactionForm from './QuickTransactionForm';

describe('QuickTransactionForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-selects matching currency account, lets user pick category chip in 1 tap, and submits', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 'tx-1' }),
    } as Response);
    const onSuccess = vi.fn();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <QuickTransactionForm
        accounts={[
          {
            id: 'acc-usd',
            name: 'Efectivo USD',
            type: 'CASH',
            currency: 'USD',
            initialBalance: 0,
            isActive: true,
            createdAt: '2026-12-29',
          },
          {
            id: 'acc-ves',
            name: 'Pago Móvil Bs.',
            type: 'BANK',
            currency: 'VES',
            initialBalance: 0,
            isActive: true,
            createdAt: '2026-12-29',
          },
        ]}
        categories={[
          { id: 'cat-food', name: 'Alimentación', type: 'EXPENSE', color: '#f97316' },
        ]}
        contacts={[]}
        rates={{
          bcvUsd: {
            id: '1',
            rateDate: '2026-12-29',
            baseCurrency: 'USD',
            targetCurrency: 'VES',
            rate: 50,
            source: 'BCV_USD',
          },
          bcvEur: null,
          usdtRef: null,
        }}
        onSuccess={onSuccess}
      />
      </QueryClientProvider>,
    );

    // Switch to VES -> auto-matches Pago Móvil Bs.
    fireEvent.click(screen.getByRole('button', { name: 'VES' }));
    expect(screen.getByText(/Pago Móvil Bs\./)).toBeInTheDocument();

    // Enter amount & tap category chip
    fireEvent.change(screen.getByLabelText('Monto del movimiento'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Alimentación' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Gasto' }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/transactions'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"accountId":"acc-ves"'),
        }),
      );
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });
});
