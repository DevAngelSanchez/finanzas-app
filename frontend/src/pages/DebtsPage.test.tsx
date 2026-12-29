import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DebtsPage from './DebtsPage';

describe('DebtsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders debts summary and switches to Agenda de Pagos tab', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/debts/schedule')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'inst-1',
              debtLoanId: 'debt-1',
              scheduledDate: '2027-01-15',
              expectedAmount: 50,
              paidAmount: 0,
              remainingAmount: 50,
              status: 'PENDING',
              currency: 'USD',
              direction: 'I_OWE',
              contact: { id: 'c-1', name: 'Carlos', type: 'PERSON' },
            },
          ],
        } as Response;
      }
      if (url.includes('/debts')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [],
            summary: {
              totalIOweUsd: 50,
              totalOwedToMeUsd: 20,
              overdueCount: 0,
              upcomingCount: 1,
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => [] } as Response;
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <DebtsPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Agenda de Pagos (1)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Agenda de Pagos (1)' }));

    await waitFor(() => {
      expect(screen.getAllByText('Carlos').length).toBeGreaterThan(0);
      expect(screen.getAllByText('2027-01-15').length).toBeGreaterThan(0);
    });
  });
});
