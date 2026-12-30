import type { Currency, LatestRates } from '../types';

/**
 * Formats a number deterministically with '.' as thousands separator and ',' as decimal separator
 * (e.g. 29000 -> "29.000,00", 1500000.5 -> "1.500.000,50"), even for 4-digit numbers.
 */
export function formatSpanishNumber(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const [intPart, decPart] = Math.abs(safe).toFixed(decimals).split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${isNeg ? '-' : ''}${groupedInt}${decPart !== undefined ? `,${decPart}` : ''}`;
}

export function formatMoney(amount: number, currency: Currency): string {
  const formatted = formatSpanishNumber(amount, 2);

  switch (currency) {
    case 'USD':
      return `$${formatted}`;
    case 'VES':
      return `Bs. ${formatted}`;
    case 'EUR':
      return `€${formatted}`;
    case 'USDT':
      return `${formatted} USDT`;
  }
}

export function estimateConversion(
  amount: number,
  currency: Currency,
  rates: LatestRates | null,
  manualRate?: number,
): { usd: number; ves: number; rateUsed: number } | null {
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const bcvUsd = rates?.bcvUsd?.rate;
  const bcvEur = rates?.bcvEur?.rate;
  const usdtRef = rates?.usdtRef?.rate;

  if (currency === 'USD') {
    const rate = manualRate || bcvUsd;
    if (!rate) return null;
    return {
      usd: Math.round(amount * 100) / 100,
      ves: Math.round(amount * rate * 100) / 100,
      rateUsed: rate,
    };
  }

  if (currency === 'VES') {
    const rate = manualRate || bcvUsd;
    if (!rate) return null;
    return {
      usd: Math.round((amount / rate) * 100) / 100,
      ves: Math.round(amount * 100) / 100,
      rateUsed: rate,
    };
  }

  if (currency === 'USDT') {
    const rate = manualRate || usdtRef || bcvUsd;
    if (!rate) return null;
    return {
      usd: Math.round(amount * 100) / 100,
      ves: Math.round(amount * rate * 100) / 100,
      rateUsed: rate,
    };
  }

  const eurRate = manualRate || bcvEur;
  if (!eurRate) return null;
  const ves = Math.round(amount * eurRate * 100) / 100;
  const usdRate = bcvUsd || eurRate;
  return {
    usd: Math.round((ves / usdRate) * 100) / 100,
    ves,
    rateUsed: eurRate,
  };
}
