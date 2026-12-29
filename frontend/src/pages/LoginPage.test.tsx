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

  it('does not render Google OAuth section while temporarily disabled', () => {
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    expect(screen.queryByRole('link', { name: /Google/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/i })).not.toBeInTheDocument();
  });
});
