import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import Layout from './Layout';

describe('Layout mobile navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        bcvUsd: { id: '1', rateDate: '2026-12-29', baseCurrency: 'USD', targetCurrency: 'VES', rate: 50, source: 'BCV_USD' },
        bcvEur: null,
        usdtRef: null,
      }),
    } as Response);
  });

  it('renders mobile bottom tab bar with central Scan button and opens Más drawer', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/']}>
          <ThemeProvider>
            <AuthProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/" element={<div>Contenido Inicio</div>} />
                </Route>
              </Routes>
            </AuthProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByLabelText('Navegación móvil')).toBeInTheDocument();
    expect(screen.getByLabelText('Escanear recibo con IA')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Más' }));
    expect(screen.getByText('Contactos y Comercios')).toBeInTheDocument();
    expect(screen.getByText('Cuentas y Billeteras')).toBeInTheDocument();
  });
});
