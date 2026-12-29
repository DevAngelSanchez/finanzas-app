import { useEffect, useState, type FormEvent } from 'react';
import { Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_URL, apiRequest } from '../lib/api';

export default function LoginPage() {
  const { login, register, sessionExpiredNotice, clearSessionNotice } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    apiRequest<{ google: boolean }>('/auth/providers')
      .then((res) => setGoogleEnabled(res.google))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionNotice();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="neu-input h-11 w-full rounded-xl px-4 text-sm"
            />
          </div>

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

        <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-300/60 dark:bg-slate-700/60" />
          o continúa con
          <div className="h-px flex-1 bg-slate-300/60 dark:bg-slate-700/60" />
        </div>

        {googleEnabled ? (
          <a
            href={`${API_URL}/auth/google`}
            className="neu-btn flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-800 dark:text-white"
          >
            Continuar con Google
          </a>
        ) : (
          <button
            type="button"
            disabled
            title="Configura GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en backend/.env para activar"
            className="neu-inset-sm flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl text-xs font-medium text-slate-400"
          >
            Google OAuth (configurar en backend/.env)
          </button>
        )}
      </div>
    </div>
  );
}
