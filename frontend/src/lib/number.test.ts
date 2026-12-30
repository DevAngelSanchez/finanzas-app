import { describe, expect, it } from 'vitest';
import { formatNumberForInput, parseDecimal, sanitizeDecimalInput } from './number';

describe('decimal input helpers (thousands dots + iOS comma support)', () => {
  it('formats thousands with dots and decimals with commas while stripping invalid chars', () => {
    expect(sanitizeDecimalInput('29000')).toBe('29.000');
    expect(sanitizeDecimalInput('1500000')).toBe('1.500.000');
    expect(sanitizeDecimalInput('29000,50')).toBe('29.000,50');
    expect(sanitizeDecimalInput('12,50')).toBe('12,50');
    expect(sanitizeDecimalInput('12.50')).toBe('12,50');
    expect(sanitizeDecimalInput('12,5,0abc')).toBe('12,50');
    expect(sanitizeDecimalInput('-1000,5', false)).toBe('1.000,5');
    expect(sanitizeDecimalInput('-1000,5', true)).toBe('-1.000,5');
  });

  it('parses formatted thousands, comma decimals, and English decimals into numbers', () => {
    expect(parseDecimal('29.000')).toBe(29000);
    expect(parseDecimal('29.000,50')).toBe(29000.5);
    expect(parseDecimal('1.500.000,25')).toBe(1500000.25);
    expect(parseDecimal('12,50')).toBe(12.5);
    expect(parseDecimal('12.50')).toBe(12.5);
    expect(parseDecimal('950,0484')).toBe(950.0484);
    expect(Number.isNaN(parseDecimal(''))).toBe(true);
    expect(Number.isNaN(parseDecimal(','))).toBe(true);
  });

  it('formats numeric values for prefilled inputs', () => {
    expect(formatNumberForInput(29000)).toBe('29.000');
    expect(formatNumberForInput(1250.5)).toBe('1.250,5');
  });
});
