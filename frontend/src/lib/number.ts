/**
 * Sanitizes decimal text input allowing both '.' and ',' (essential for iOS Spanish keyboards
 * where the decimal pad only offers ','). Keeps at most one decimal separator.
 */
export function sanitizeDecimalInput(raw: string, allowNegative = false): string {
  let cleaned = raw.replace(/[^\d.,-]/g, '');
  if (!allowNegative) {
    cleaned = cleaned.replace(/-/g, '');
  } else {
    const isNeg = cleaned.startsWith('-');
    cleaned = (isNeg ? '-' : '') + cleaned.replace(/-/g, '');
  }

  // Keep only the first decimal separator (either ',' or '.')
  let seenSeparator = false;
  let result = '';
  for (const ch of cleaned) {
    if (ch === ',' || ch === '.') {
      if (!seenSeparator) {
        seenSeparator = true;
        result += ch;
      }
    } else {
      result += ch;
    }
  }
  return result;
}

/**
 * Parses a decimal string with either '.' or ',' into a finite number (or NaN if invalid/empty).
 */
export function parseDecimal(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized || normalized === '.' || normalized === '-' || normalized === '-.') {
    return Number.NaN;
  }
  return Number(normalized);
}
