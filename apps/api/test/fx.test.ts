import { describe, expect, it } from 'vitest';
import {
  convertCents,
  convertShares,
  formatRate,
  frankfurterRates,
  normaliseCurrency,
  parseRate,
} from '../src/lib/fx.js';
import { computeBalances, MoneyError, settleUp } from '../src/lib/money.js';

describe('normaliseCurrency', () => {
  it('accepts any ISO 4217 code, in any case', () => {
    expect(normaliseCurrency('usd')).toBe('USD');
    expect(normaliseCurrency(' JPY ')).toBe('JPY');
    expect(normaliseCurrency('KWD')).toBe('KWD');
  });
  it('rejects codes that are not currencies', () => {
    expect(() => normaliseCurrency('ABC')).toThrow(MoneyError);
    expect(() => normaliseCurrency('EURO')).toThrow(MoneyError);
    expect(() => normaliseCurrency('')).toThrow(MoneyError);
  });
});

describe('rates', () => {
  it('parses and formats exactly, up to 8 decimals', () => {
    expect(formatRate(parseRate('0.92'))).toBe('0.92');
    expect(formatRate(parseRate('1'))).toBe('1');
    expect(formatRate(parseRate('0.00612345'))).toBe('0.00612345');
    expect(formatRate(parseRate('3.50000000'))).toBe('3.5');
  });
  it('rejects zero, negative and over-precise rates', () => {
    expect(() => parseRate('0')).toThrow(MoneyError);
    expect(() => parseRate('-1')).toThrow(MoneyError);
    expect(() => parseRate('0.123456789')).toThrow(MoneyError);
    expect(() => parseRate('abc')).toThrow(MoneyError);
  });
});

describe('convertCents', () => {
  it('converts with half-up rounding', () => {
    expect(convertCents(10000, '0.92')).toBe(9200); // 100.00 USD → 92.00 EUR
    expect(convertCents(150000, '0.00612345')).toBe(919); // ¥1,500 → €9.19 (9.185 rounds up)
    expect(convertCents(1, '0.5')).toBe(1);
    expect(convertCents(1, '0.49')).toBe(0);
    expect(convertCents(-10000, '0.92')).toBe(-9200);
  });
  it('stays exact at the largest amounts', () => {
    // 9,999,999,999.99 × 1.23456789 = 12,345,678,899.9876…
    expect(convertCents(999_999_999_999, '1.23456789')).toBe(1_234_567_889_999);
  });
});

describe('convertShares', () => {
  it('keeps the proportions and sums exactly to the converted total', () => {
    const shares = [
      { userId: 'a', cents: 3334 },
      { userId: 'b', cents: 3333 },
      { userId: 'c', cents: 3333 },
    ];
    const out = convertShares(shares, 9200);
    expect(out.reduce((s, x) => s + x.cents, 0)).toBe(9200);
    expect(out.map((s) => s.cents)).toEqual([3067, 3067, 3066]);
  });

  it('feeds balances and settle-up in the trip currency', () => {
    // a paid $100 split with b (rate 0.92 → €92); b paid €20 split with a.
    const usd = {
      paidById: 'a',
      amountCents: 9200,
      shares: convertShares(
        [
          { userId: 'a', cents: 5000 },
          { userId: 'b', cents: 5000 },
        ],
        9200,
      ),
    };
    const eur = {
      paidById: 'b',
      amountCents: 2000,
      shares: [
        { userId: 'a', cents: 1000 },
        { userId: 'b', cents: 1000 },
      ],
    };
    const balances = computeBalances([usd, eur], ['a', 'b']);
    expect(Object.fromEntries(balances)).toEqual({ a: 3600, b: -3600 });
    expect(settleUp(balances)).toEqual([{ fromId: 'b', toId: 'a', cents: 3600 }]);
  });
});

describe('frankfurterRates', () => {
  const fakeFetch = (body: unknown, status = 200) => {
    const calls: string[] = [];
    const impl = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
    return { impl, calls };
  };

  it('asks for the day and returns the rate as an exact decimal string', async () => {
    const f = fakeFetch({ base: 'USD', date: '2026-12-09', rates: { EUR: 0.9231 } });
    const rates = frankfurterRates(f.impl);
    expect(await rates.rate('USD', 'EUR', '2026-12-10')).toEqual({
      rate: '0.9231',
      date: '2026-12-09',
    });
    await rates.rate('USD', 'EUR', '2026-12-10');
    expect(f.calls).toEqual(['https://api.frankfurter.dev/v1/2026-12-10?base=USD&symbols=EUR']);
  });

  it('needs no lookup for the same currency', async () => {
    const f = fakeFetch({});
    expect(await frankfurterRates(f.impl).rate('EUR', 'EUR', '2026-12-10')).toEqual({
      rate: '1',
      date: '2026-12-10',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('returns null for a currency the source does not cover', async () => {
    const f = fakeFetch({ message: 'not found' }, 404);
    expect(await frankfurterRates(f.impl).rate('VND', 'EUR', '2026-12-10')).toBeNull();
  });

  it('throws on an outage and does not cache it', async () => {
    const f = fakeFetch({}, 503);
    const rates = frankfurterRates(f.impl);
    await expect(rates.rate('USD', 'EUR', '2026-12-10')).rejects.toThrow('503');
    await expect(rates.rate('USD', 'EUR', '2026-12-10')).rejects.toThrow('503');
    expect(f.calls).toHaveLength(2);
  });
});
