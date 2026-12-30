/**
 * Formats integer digits with '.' as thousands separator (e.g. "29000" -> "29.000").
 */
function addThousandDots(intDigits: string): string {
  if (!intDigits) return '';
  // Preserve single leading zero when typing "0,5"
  const normalized = intDigits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Sanitizes and live-formats decimal text input with '.' for thousands and ',' for decimals
 * (e.g. "29000" -> "29.000", "29000,50" -> "29.000,50", "1500000,25" -> "1.500.000,25").
 * Also supports desktop '.' decimal typing when the user types a trailing dot or pastes "12.50".
 */
export function sanitizeDecimalInput(raw: string, allowNegative = false): string {
  let cleaned = raw.replace(/[^\d.,-]/g, '');
  let sign = '';
  if (allowNegative && cleaned.startsWith('-')) {
    sign = '-';
  }
  cleaned = cleaned.replace(/-/g, '');

  if (!cleaned) return sign;

  // Case 1: User already has a comma decimal separator
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx !== -1) {
    const intRaw = cleaned.slice(0, commaIdx).replace(/\D/g, '');
    const decRaw = cleaned.slice(commaIdx + 1).replace(/\D/g, '');
    const groupedInt = intRaw ? addThousandDots(intRaw) : '0';
    return `${sign}${groupedInt},${decRaw}`;
  }

  // Case 2: No comma yet, check if user typed a trailing dot (seeking decimal) or pasted "12.50"
  if (cleaned.endsWith('.')) {
    const intRaw = cleaned.slice(0, -1).replace(/\D/g, '');
    const groupedInt = intRaw ? addThousandDots(intRaw) : '0';
    return `${sign}${groupedInt},`;
  }

  const dotParts = cleaned.split('.');
  if (dotParts.length === 2 && dotParts[1].length > 0 && dotParts[1].length <= 2) {
    // Likely pasted English decimal like "12.50" or "950.5"
    const intRaw = dotParts[0].replace(/\D/g, '');
    const decRaw = dotParts[1].replace(/\D/g, '');
    const groupedInt = intRaw ? addThousandDots(intRaw) : '0';
    return `${sign}${groupedInt},${decRaw}`;
  }

  // Otherwise treat dots as existing thousands separators and re-group cleanly
  const digits = cleaned.replace(/\D/g, '');
  return `${sign}${addThousandDots(digits)}`;
}

/**
 * Formats a numeric value into a localized input string with '.' thousands and ',' decimals.
 */
export function formatNumberForInput(value: number): string {
  if (!Number.isFinite(value)) return '';
  const isNeg = value < 0;
  const [intPart, decPart] = String(Math.abs(value)).split('.');
  const grouped = addThousandDots(intPart);
  return `${isNeg ? '-' : ''}${grouped}${decPart ? `,${decPart}` : ''}`;
}

/**
 * Parses a localized decimal string ("29.000,50", "1.500.000", "12,50", or "12.50") into a number.
 */
export function parseDecimal(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === ',' || trimmed === '.' || trimmed === '-') {
    return Number.NaN;
  }

  if (trimmed.includes(',')) {
    const normalized = trimmed.replace(/\./g, '').replace(',', '.');
    return Number(normalized);
  }

  // If no comma, check if single dot with 1-2 decimals (e.g. "12.50") vs thousands ("29.000")
  const dotParts = trimmed.split('.');
  if (dotParts.length === 2 && dotParts[1].length > 0 && dotParts[1].length <= 2) {
    return Number(trimmed);
  }

  return Number(trimmed.replace(/\./g, ''));
}
