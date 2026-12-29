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
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950 md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col">
        <div className="flex items-center gap-2.5 border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">Finanzas</p>
              <p className="text-[11px] text-stone-500">Base USD · BCV</p>
            </div>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 py-3">
          {desktopNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-stone-900 text-stone-50 dark:bg-stone-800 dark:text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-900 dark:hover:text-stone-100'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-stone-200 p-4 dark:border-stone-800">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-200 text-xs font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {user?.name?.slice(0, 2).toUpperCase() || 'US'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                {user?.name}
              </p>
              <p className="truncate text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 dark:border-stone-800 dark:text-stone-300 dark:hover:bg-stone-900 dark:hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top App Bar */}
        <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-stone-800 dark:bg-stone-950/95 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900">
                <Wallet className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold tracking-tight text-stone-900 dark:text-white">
                {currentTitle}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/rates"
                className="tabular-nums rounded-full border border-stone-200 bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-800 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-200"
              >
                BCV {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
              </Link>
              <button
                onClick={toggleTheme}
                aria-label="Cambiar tema"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Top Header */}
        <header className="hidden border-b border-stone-200 bg-white/90 px-6 py-3 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90 md:block lg:px-8">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Sesión activa:{' '}
              <span className="font-medium text-stone-900 dark:text-stone-100">{user?.name}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="tabular-nums rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 font-medium text-stone-800 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-200">
                BCV USD: {rates?.bcvUsd ? `Bs. ${rates.bcvUsd.rate.toFixed(2)}` : '—'}
              </span>
              {rates?.bcvEur && (
                <span className="tabular-nums rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-600 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300">
                  BCV EUR: Bs. {rates.bcvEur.rate.toFixed(2)}
                </span>
              )}
              <button
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-700 transition hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'Claro' : 'Oscuro'}
              </button>
            </div>
          </div>
        </header>

        {/* Page Content (extra bottom padding on mobile for bottom nav) */}
        <main className="w-full flex-1 px-4 pt-4 pb-24 sm:px-6 md:py-6 lg:px-8 xl:px-10">
          <Outlet />
        </main>
      </div>

      {/* Mobile "Más" Bottom Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="safe-bottom w-full rounded-t-2xl border-t border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  {user?.name?.slice(0, 2).toUpperCase() || 'US'}
                </div>
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-white">
                    {user?.name}
                  </p>
                  <p className="text-xs text-stone-500">{user?.email}</p>
                </div>
              </div>
              <button
                onClick={() => setMoreOpen(false)}
                aria-label="Cerrar menú"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {mobileMoreItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-[48px] items-center gap-3 rounded-xl px-4 text-sm font-medium ${
                      isActive
                        ? 'bg-stone-900 text-white dark:bg-stone-800'
                        : 'bg-stone-50 text-stone-800 active:bg-stone-200 dark:bg-stone-950 dark:text-stone-200'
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
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-medium text-rose-600 active:bg-stone-100 dark:border-stone-800 dark:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegación móvil"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 px-2 pt-1.5 backdrop-blur dark:border-stone-800 dark:bg-stone-950/95 md:hidden"
      >
        <div className="grid grid-cols-5 items-end">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
                isActive ? 'text-stone-900 dark:text-white' : 'text-stone-400 dark:text-stone-500'
              }`
            }
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Inicio</span>
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
                isActive ? 'text-stone-900 dark:text-white' : 'text-stone-400 dark:text-stone-500'
              }`
            }
          >
            <History className="h-5 w-5" />
            <span>Movimientos</span>
          </NavLink>

          {/* Center Elevated AI Scan Button */}
          <div className="flex flex-col items-center justify-end">
            <NavLink
              to="/scan"
              aria-label="Escanear recibo con IA"
              className="mb-0.5 -mt-5 flex h-13 w-13 items-center justify-center rounded-full bg-stone-900 text-stone-50 shadow-lg ring-4 ring-stone-50 active:scale-95 dark:bg-stone-100 dark:text-stone-950 dark:ring-stone-950"
            >
              <Camera className="h-6 w-6" />
            </NavLink>
            <span className="pb-1 text-[10px] font-medium text-stone-700 dark:text-stone-300">
              Escanear
            </span>
          </div>

          <NavLink
            to="/debts"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
                isActive ? 'text-stone-900 dark:text-white' : 'text-stone-400 dark:text-stone-500'
              }`
            }
          >
            <CalendarClock className="h-5 w-5" />
            <span>Deudas</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
              moreOpen || isMoreRouteActive
                ? 'text-stone-900 dark:text-white'
                : 'text-stone-400 dark:text-stone-500'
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
