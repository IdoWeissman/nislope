import { describe, expect, it } from 'vitest';
import { centsToDecimal, convertCents, equalShares, isValidRate, parseCents } from './money';

describe('client money helpers', () => {
  it('parses and formats', () => {
    expect(parseCents('184')).toBe(18400);
    expect(parseCents('1.5')).toBe(150);
    expect(parseCents('1.234')).toBeNull();
    expect(centsToDecimal(4210)).toBe('42.10');
  });
  it('splits equally like the API', () => {
    expect(equalShares(10000, 3)).toEqual([3334, 3333, 3333]);
  });
  it('converts at a rate like the API', () => {
    expect(convertCents(10000, '0.92')).toBe(9200);
    expect(convertCents(150000, '0.00612345')).toBe(919);
    expect(convertCents(10000, '0')).toBeNull();
    expect(convertCents(10000, '1.123456789')).toBeNull();
    expect(isValidRate('1')).toBe(true);
    expect(isValidRate('')).toBe(false);
  });
});
