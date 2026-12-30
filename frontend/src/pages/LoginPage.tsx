import { useEffect, useState, type FormEvent } from 'react';
import { Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const SESSION_NOTICE_DURATION_MS = 60 * 1000;
const REMEMBER_KEY = 'finanzas_remembered_credentials';

function loadRememberedCredentials(): { email: string; password: string } | null {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; password?: string };
    if (typeof parsed.email === 'string' && typeof parsed.password === 'string') {
      return { email: parsed.email, password: parsed.password };
    }
    return null;
  } catch {
    return null;
  }
}

export default function LoginPage() {
  const { login, register, sessionExpiredNotice, clearSessionNotice } = useAuth();
  const initialRemembered = loadRememberedCredentials();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialRemembered?.email ?? '');
  const [password, setPassword] = useState(initialRemembered?.password ?? '');
  const [rememberMe, setRememberMe] = useState(Boolean(initialRemembered));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!sessionExpiredNotice) return;
    const timer = window.setTimeout(() => {
      clearSessionNotice();
    }, SESSION_NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [sessionExpiredNotice, clearSessionNotice]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionNotice();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        if (rememberMe) {
          localStorage.setItem(REMEMBER_KEY, JSON.stringify({ email, password }));
        } else {
          localStorage.removeItem(REMEMBER_KEY);
        }
      } else {
        await register(name, email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error al autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="neu-bg flex min-h-[100dvh] w-full items-center justify-center px-4 py-10">
      <div className="neu-card w-full max-w-md rounded-3xl p-8">
        <div className="mb-7 flex items-center gap-3.5">
          <div className="neu-card-sm flex h-12 w-12 items-center justify-center rounded-2xl text-slate-800 dark:text-slate-100">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-white">
              Finanzas App
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Control multi-moneda · Base USD
            </p>
          </div>
        </div>

        <div className="neu-inset mb-6 grid grid-cols-2 rounded-2xl p-1.5 text-sm">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-xl py-2 font-semibold transition ${
              mode === 'login'
                ? 'neu-card-sm text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-xl py-2 font-semibold transition ${
              mode === 'register'
                ? 'neu-card-sm text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        {sessionExpiredNotice && (
          <div className="neu-inset-sm mb-4 rounded-xl px-4 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-400">
            {sessionExpiredNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nombre
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre"
                className="neu-input h-11 w-full rounded-xl px-4 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="neu-input h-11 w-full rounded-xl px-4 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Contraseña
            </label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 6 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
              className="neu-input h-11 w-full rounded-xl px-4 text-sm"
            />
          </div>

          {mode === 'login' && (
            <label className="flex cursor-pointer items-center gap-2.5 pt-0.5 text-xs font-medium text-slate-600 select-none dark:text-slate-300">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberMe(checked);
                  if (!checked) {
                    localStorage.removeItem(REMEMBER_KEY);
                  }
                }}
                className="h-4 w-4 rounded accent-slate-800 dark:accent-slate-200"
              />
              Recordar mis credenciales en este dispositivo
            </label>
          )}

          {error && (
            <div className="neu-inset-sm rounded-xl px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="neu-btn-primary mt-2 h-11 w-full rounded-2xl text-sm font-semibold disabled:opacity-60"
          >
            {submitting
              ? 'Procesando...'
              : mode === 'login'
                ? 'Entrar a mi cuenta'
                : 'Crear cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
