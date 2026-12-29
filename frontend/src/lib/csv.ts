import type { Transaction } from '../types';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(transactions: Transaction[]): string {
  const headers = [
    'Fecha',
    'Tipo',
    'Descripción',
    'Contacto',
    'Categoría',
    'Cuenta',
    'Monto Original',
    'Moneda',
    'Tasa Aplicada',
    'Fuente Tasa',
    'Anclado USD',
    'Anclado VES',
    'Vía IA',
  ];

  const rows = transactions.map((tx) =>
    [
      tx.transactionDate.slice(0, 10),
      tx.type === 'INCOME' ? 'Ingreso' : tx.type === 'EXPENSE' ? 'Gasto' : 'Transferencia',
      tx.description ?? '',
      tx.contact?.name ?? '',
      tx.category?.name ?? '',
      tx.account?.name ?? '',
      tx.originalAmount.toFixed(2),
      tx.originalCurrency,
      tx.exchangeRateUsed.toFixed(4),
      tx.rateSource,
      tx.amountUsd.toFixed(2),
      tx.amountVes.toFixed(2),
      tx.createdViaAi ? 'Sí' : 'No',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

export function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
