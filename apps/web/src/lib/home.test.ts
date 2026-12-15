import { describe, expect, it } from 'vitest';
import { shareInHome } from './home';

const ils = { currency: 'ILS', rate: '3.97' };
const row = { amount: '100.00', viewerShare: '33.34', homeAmount: '397.00', currency: 'EUR' };

describe('shareInHome', () => {
  it('shows my share of a shared expense in my home currency, at the rate of its day', () => {
    expect(shareInHome(row, ils)).toBe('≈ ₪132.36');
    expect(shareInHome({ ...row, viewerShare: '25.00', amount: '100.00' }, ils)).toBe('≈ ₪99.25');
  });

  it('shows nothing without a home currency, a home amount, or when paid in it', () => {
    expect(shareInHome(row, null)).toBeNull();
    expect(shareInHome({ ...row, homeAmount: null }, ils)).toBeNull();
    expect(shareInHome({ ...row, currency: 'ILS' }, ils)).toBeNull();
    expect(shareInHome({ ...row, amount: '0.00' }, ils)).toBeNull();
  });
});
