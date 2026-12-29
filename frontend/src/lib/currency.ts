import type { Currency, LatestRates } from '../types';

export function formatMoney(amount: number, currency: Currency): string {
  const formatted = amount.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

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
