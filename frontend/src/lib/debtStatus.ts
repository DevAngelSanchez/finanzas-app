import type { Currency, DebtStatus, InstallmentStatus, LatestRates } from '../types';

export function formatDebtStatus(status: DebtStatus | string): string {
  switch (status) {
    case 'ACTIVE':
      return 'Activa';
    case 'PAID':
      return 'Pagada';
    case 'OVERDUE':
      return 'Vencida';
    case 'CANCELLED':
      return 'Cancelada';
    default:
      return status;
  }
}

export function formatInstallmentStatus(status: InstallmentStatus | string): string {
  switch (status) {
    case 'PENDING':
      return 'Pendiente';
    case 'PARTIAL':
      return 'Abono parcial';
    case 'PAID':
      return 'Pagada';
    case 'OVERDUE':
      return 'Vencida';
    default:
      return status;
  }
}

/**
 * Converts an amount from one currency to another using latest BCV/USDT rates or an optional manual rate.
 */
export function convertCurrencyAmount(
  amount: number,
  from: Currency,
  to: Currency,
  rates: LatestRates | null,
  manualRate?: number,
): { converted: number; rateUsed: number } | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (from === to) return { converted: Math.round(amount * 100) / 100, rateUsed: 1 };

  const bcvUsd = rates?.bcvUsd?.rate ?? 0;
  const bcvEur = rates?.bcvEur?.rate ?? 0;
  const usdtRef = rates?.usdtRef?.rate ?? bcvUsd;

  const rateToVes = (curr: Currency): number => {
    if (curr === 'VES') return 1;
    if (manualRate && manualRate > 0) return manualRate;
    if (curr === 'USD') return bcvUsd;
    if (curr === 'USDT') return usdtRef || bcvUsd;
    if (curr === 'EUR') return bcvEur || bcvUsd;
    return 0;
  };

  // Direct manual rate between VES and another currency
  if (manualRate && manualRate > 0) {
    if (to === 'VES') {
      return { converted: Math.round(amount * manualRate * 100) / 100, rateUsed: manualRate };
    }
    if (from === 'VES') {
      return { converted: Math.round((amount / manualRate) * 100) / 100, rateUsed: manualRate };
    }
  }

  const fromVes = rateToVes(from);
  const toVes = rateToVes(to);
  if (fromVes <= 0 || toVes <= 0) return null;

  const inVes = amount * fromVes;
  const converted = Math.round((inVes / toVes) * 100) / 100;
  const rateUsed = to === 'VES' ? fromVes : from === 'VES' ? toVes : Math.round((fromVes / toVes) * 10000) / 10000;
  return { converted, rateUsed };
}
