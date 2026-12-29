import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import LoginPage from './LoginPage';

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('switches between login and register modes showing the name input on register', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ google: false }),
    } as Response);

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    expect(screen.queryByPlaceholderText('Tu nombre')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Tu nombre')).toBeInTheDocument();
    });
  });

  it('renders Google OAuth link when backend reports google provider enabled', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ google: true }),
    } as Response);

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Continuar con Google' })).toBeInTheDocument();
    });
  });
});
