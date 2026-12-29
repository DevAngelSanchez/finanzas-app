import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  CalendarClock,
  Camera,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Sun,
  Tags,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../lib/api';
import type { LatestRates } from '../types';

const desktopNavItems = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard, end: true },
  { to: '/scan', label: 'Escanear IA', icon: Camera },
  { to: '/transactions', label: 'Movimientos', icon: History },
  { to: '/debts', label: 'Deudas y Agenda', icon: CalendarClock },
  { to: '/contacts', label: 'Contactos', icon: Users },
  { to: '/accounts', label: 'Cuentas', icon: CreditCard },
  { to: '/categories', label: 'Categorías', icon: Tags },
  { to: '/rates', label: 'Tasas BCV', icon: ArrowLeftRight },
];

const mobileMoreItems = [
  { to: '/contacts', label: 'Contactos y Comercios', icon: Users },
  { to: '/accounts', label: 'Cuentas y Billeteras', icon: CreditCard },
  { to: '/categories', label: 'Categorías', icon: Tags },
  { to: '/rates', label: 'Tasas de Cambio BCV', icon: ArrowLeftRight },
];

const routeTitles: Record<string, string> = {
  '/': 'Resumen',
  '/scan': 'Escanear Recibo',
  '/transactions': 'Movimientos',
  '/debts': 'Deudas y Agenda',
  '/contacts': 'Contactos',
  '/accounts': 'Cuentas',
  '/categories': 'Categorías',
  '/rates': 'Tasas BCV',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [rates, setRates] = useState<LatestRates | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    apiRequest<LatestRates>('/exchange-rates/latest')
      .then(setRates)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  const currentTitle = routeTitles[location.pathname] ?? 'Finanzas';
  const isMoreRouteActive = mobileMoreItems.some((item) => item.to === location.pathname);

  return (
    <div className="neu-bg min-h-[100dvh] w-full max-w-full overflow-x-clip md:flex">
      {/* Desktop Neumorphic Sidebar */}
      <aside className="hidden neu-bg border-r neu-divider md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col">
        <div className="flex items-center gap-3 px-5 py-5">
          <Link to="/" className="flex items-center gap-3">
            <div className="neu-card-sm flex h-10 w-10 items-center justify-center rounded-xl text-slate-800 dark:text-slate-100">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-800 dark:text-slate-100">
                Finanzas
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Base USD · BCV</p>
            </div>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-2 px-4 py-2">
          {desktopNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'neu-inset text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4">
          <div className="neu-card-sm rounded-2xl p-3.5">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="neu-inset-sm flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200">
                {user?.name?.slice(0, 2).toUpperCase() || 'US'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {user?.name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              className="neu-btn flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-[100dvh] w-full min-w-0 flex-1 flex-col">
        {/* Mobile Top App Bar */}
        <header className="neu-bg sticky top-0 z-30 w-full border-b neu-divider px-4 py-3 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="neu-card-sm flex h-9 w-9 items-center justify-center rounded-xl text-slate-800 dark:text-slate-100">
                <Wallet className="h-4 w-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-slate-800 dark:text-white">
                {currentTitle}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                to="/rates"
                className="neu-inset-sm tabular-nums rounded-full px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
              >
                BCV {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
              </Link>
              <button
                onClick={toggleTheme}
                aria-label="Cambiar tema"
                className="neu-btn flex h-9 w-9 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Top Header */}
        <header className="hidden neu-bg px-6 pt-5 pb-2 md:block lg:px-8 xl:px-10">
          <div className="neu-card-sm flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sesión activa:{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-100">{user?.name}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="neu-inset-sm tabular-nums rounded-full px-3 py-1 font-semibold text-slate-700 dark:text-slate-200">
                BCV USD: {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
              </span>
              {rates?.bcvEur && (
                <span className="neu-inset-sm tabular-nums rounded-full px-3 py-1 text-slate-600 dark:text-slate-300">
                  BCV EUR: Bs. {rates.bcvEur.rate.toFixed(2)}
                </span>
              )}
              <button
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="neu-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium text-slate-700 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'Claro' : 'Oscuro'}
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex w-full min-w-0 flex-1 flex-col px-4 pt-5 pb-24 sm:px-6 md:py-6 lg:px-8 xl:px-10">
          <div key={location.pathname} className="neu-page-enter w-full min-w-0 flex-1">
            <Outlet />
          </div>

          <footer className="mt-auto pt-8">
            <div className="border-t neu-divider pt-4 pb-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                <span>© {new Date().getFullYear()}</span>
                <a
                  href="https://github.com/DevAngelSanchez"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-slate-700 hover:underline dark:text-slate-200"
                >
                  DevAngelSanchez
                </a>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-medium">v1.2.0</span>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile "Más" Bottom Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="neu-card neu-sheet-enter safe-bottom w-full rounded-t-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="neu-inset-sm flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-slate-700 dark:text-slate-200">
                  {user?.name?.slice(0, 2).toUpperCase() || 'US'}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    {user?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                </div>
              </div>
              <button
                onClick={() => setMoreOpen(false)}
                aria-label="Cerrar menú"
                className="neu-btn flex h-9 w-9 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {mobileMoreItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-[50px] items-center gap-3 rounded-2xl px-4 text-sm font-medium ${
                      isActive
                        ? 'neu-inset text-slate-900 dark:text-white'
                        : 'neu-btn text-slate-700 dark:text-slate-200'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </NavLink>
              ))}
            </div>

            <button
              onClick={logout}
              className="neu-btn mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-rose-600 dark:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </div>
        </div>
      )}

      {/* Mobile Neumorphic Bottom Tab Bar */}
      <nav
        aria-label="Navegación móvil"
        className="neu-card safe-bottom fixed inset-x-0 bottom-0 z-40 w-full rounded-t-3xl px-2 pt-2 md:hidden"
      >
        <div className="grid grid-cols-5 items-end">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `mx-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition ${
                isActive
                  ? 'neu-inset-sm text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Inicio</span>
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `mx-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition ${
                isActive
                  ? 'neu-inset-sm text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <History className="h-5 w-5" />
            <span>Movimientos</span>
          </NavLink>

          {/* Center Elevated Neumorphic Scan Button */}
          <div className="flex flex-col items-center justify-end">
            <NavLink
              to="/scan"
              aria-label="Escanear recibo con IA"
              className="neu-fab mb-1 -mt-6 flex h-14 w-14 items-center justify-center rounded-full"
            >
              <Camera className="h-6 w-6" />
            </NavLink>
            <span className="pb-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              Escanear
            </span>
          </div>

          <NavLink
            to="/debts"
            className={({ isActive }) =>
              `mx-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition ${
                isActive
                  ? 'neu-inset-sm text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <CalendarClock className="h-5 w-5" />
            <span>Deudas</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`mx-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition ${
              moreOpen || isMoreRouteActive
                ? 'neu-inset-sm text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>Más</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
