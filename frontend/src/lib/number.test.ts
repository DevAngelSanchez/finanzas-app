import { describe, expect, it } from 'vitest';
import { parseDecimal, sanitizeDecimalInput } from './number';

describe('decimal input helpers (iOS comma support)', () => {
  it('allows comma or dot decimal separators and strips invalid chars', () => {
    expect(sanitizeDecimalInput('12,50')).toBe('12,50');
    expect(sanitizeDecimalInput('12.50')).toBe('12.50');
    expect(sanitizeDecimalInput('12,5,0abc')).toBe('12,50');
    expect(sanitizeDecimalInput('-10,5', false)).toBe('10,5');
    expect(sanitizeDecimalInput('-10,5', true)).toBe('-10,5');
  });

  it('parses both comma and dot decimal strings into numbers', () => {
    expect(parseDecimal('12,50')).toBe(12.5);
    expect(parseDecimal('12.50')).toBe(12.5);
    expect(parseDecimal('950,0484')).toBe(950.0484);
    expect(Number.isNaN(parseDecimal(''))).toBe(true);
    expect(Number.isNaN(parseDecimal(','))).toBe(true);
  });
});
