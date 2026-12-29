import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import type { AuthResponse, User } from '../types';

const INACTIVITY_LIMIT_MS = 5 * 60 * 1000; // 5 minutos
const LAST_ACTIVITY_KEY = 'finanzas_last_activity';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionExpiredNotice: string | null;
  clearSessionNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  completeOAuthLogin: (token: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const touchActivity = useCallback(() => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  }, []);

  const expireSession = useCallback(() => {
    setStoredToken(null);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    queryClient.clear();
    setUser(null);
    setSessionExpiredNotice('Tu sesión se cerró automáticamente tras 5 minutos de inactividad.');
  }, []);

  const loadSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || '0');
    if (last > 0 && Date.now() - last > INACTIVITY_LIMIT_MS) {
      expireSession();
      setLoading(false);
      return;
    }

    try {
      const me = await apiRequest<User>('/auth/me');
      setUser(me);
      touchActivity();
    } catch {
      setStoredToken(null);
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [expireSession, touchActivity]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  // Auto-logout after 5 minutes of inactivity (works even after phone sleep / background tab)
  useEffect(() => {
    if (!user) return;

    let timer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      touchActivity();
      clearTimeout(timer);
      timer = setTimeout(() => {
        expireSession();
      }, INACTIVITY_LIMIT_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || '0');
        if (last > 0 && Date.now() - last > INACTIVITY_LIMIT_MS) {
          expireSession();
        } else {
          resetTimer();
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];

    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, touchActivity, expireSession]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    queryClient.clear();
    setStoredToken(res.accessToken);
    setSessionExpiredNotice(null);
    touchActivity();
    setUser(res.user);
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    queryClient.clear();
    setStoredToken(res.accessToken);
    setSessionExpiredNotice(null);
    touchActivity();
    setUser(res.user);
  };

  const completeOAuthLogin = useCallback(
    async (token: string) => {
      queryClient.clear();
      setStoredToken(token);
      setSessionExpiredNotice(null);
      touchActivity();
      const me = await apiRequest<User>('/auth/me');
      setUser(me);
    },
    [touchActivity],
  );

  const logout = () => {
    setStoredToken(null);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    queryClient.clear();
    setSessionExpiredNotice(null);
    setUser(null);
  };

  const clearSessionNotice = () => setSessionExpiredNotice(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionExpiredNotice,
        clearSessionNotice,
        login,
        register,
        completeOAuthLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
