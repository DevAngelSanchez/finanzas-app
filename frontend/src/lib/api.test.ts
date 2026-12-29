import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, getStoredToken, setStoredToken } from './api';

describe('apiRequest & token helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('stores and clears the access token in localStorage', () => {
    setStoredToken('jwt-abc');
    expect(getStoredToken()).toBe('jwt-abc');

    setStoredToken(null);
    expect(getStoredToken()).toBeNull();
  });

  it('attaches Authorization Bearer header when token exists', async () => {
    setStoredToken('secret-token');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    } as Response);

    const data = await apiRequest<{ status: string }>('/health');

    expect(data).toEqual({ status: 'ok' });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/health'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer secret-token',
        }),
      }),
    );
  });

  it('throws readable API error message when response is not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Credenciales inválidas.' }),
    } as Response);

    await expect(apiRequest('/auth/login')).rejects.toThrow('Credenciales inválidas.');
  });
});
