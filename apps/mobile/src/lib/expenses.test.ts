import { describe, expect, it } from 'vitest';
import { settlementLine, splitPreview, splitsFor } from './expenses';

const ids = ['a', 'b', 'c'];
const all = new Set(ids);

describe('splitPreview', () => {
  it('splits equally, leftover cents to the first people', () => {
    const p = splitPreview({
      method: 'EQUAL',
      memberIds: ids,
      included: all,
      values: {},
      totalCents: 1000,
      currency: 'EUR',
    });
    expect([p.share('a'), p.share('b'), p.share('c')]).toEqual(['€3.34', '€3.33', '€3.33']);
    expect(p.hint).toBe('€3.33 each · 3 people');
    expect(p.valid).toBe(true);
  });

  it('needs at least one person and an amount', () => {
    const none = splitPreview({
      method: 'EQUAL',
      memberIds: ids,
      included: new Set(),
      values: {},
      totalCents: 1000,
      currency: 'EUR',
    });
    expect(none.valid).toBe(false);
    expect(none.hint).toBe('Choose at least one person.');
    expect(
      splitPreview({
        method: 'EQUAL',
        memberIds: ids,
        included: all,
        values: {},
        totalCents: 0,
        currency: 'EUR',
      }).valid,
    ).toBe(false);
  });

  it('checks percentages reach 100%', () => {
    const half = splitPreview({
      method: 'PERCENT',
      memberIds: ids,
      included: all,
      values: { a: '50', b: '25' },
      totalCents: 2000,
      currency: 'EUR',
    });
    expect(half.valid).toBe(false);
    expect(half.hint).toBe('Percentages add up to 75%. They need to reach 100%.');
    expect(half.share('a')).toBe('€10.00');
    const full = splitPreview({
      method: 'PERCENT',
      memberIds: ids,
      included: all,
      values: { a: '50', b: '25', c: '25' },
      totalCents: 2000,
      currency: 'EUR',
    });
    expect(full.valid).toBe(true);
  });

  it('checks exact shares reach the total', () => {
    const p = splitPreview({
      method: 'EXACT',
      memberIds: ids,
      included: all,
      values: { a: '12.50', b: '7.50' },
      totalCents: 2000,
      currency: 'EUR',
    });
    expect(p.valid).toBe(true);
    expect(p.hint).toBe('Shares add up to €20.00');
  });
});

describe('splitsFor', () => {
  it('lists who is in an equal split, or each non-zero value', () => {
    expect(splitsFor('EQUAL', ids, new Set(['a', 'c']), {})).toEqual([
      { userId: 'a' },
      { userId: 'c' },
    ]);
    expect(splitsFor('EXACT', ids, all, { a: '5', b: '0', c: '15' })).toEqual([
      { userId: 'a', value: '5' },
      { userId: 'c', value: '15' },
    ]);
  });
});

describe('settlementLine', () => {
  const noa = { id: 'n', name: 'Noa' };
  const maya = { id: 'm', name: 'Maya' };
  it('says "you" when it is you', () => {
    expect(settlementLine({ from: noa, to: maya }, 'n')).toBe('You pay Maya');
    expect(settlementLine({ from: noa, to: maya }, 'm')).toBe('Noa pays you');
    expect(settlementLine({ from: noa, to: maya }, 'x')).toBe('Noa pays Maya');
  });
});
