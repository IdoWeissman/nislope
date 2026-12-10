/**
 * Exchange rates for expenses paid in another currency than the trip's.
 *
 * A rate is a decimal string: how many units of the trip currency one unit of the expense's
 * currency is worth ("0.92" for USD → EUR). Conversion happens in integer cents with BigInt, so
 * no float ever touches money.
 */
import { apportion, MoneyError, type Share } from './money.js';

const RATE_RE = /^\d{1,10}(\.\d{1,8})?$/;
const RATE_SCALE = 100_000_000n; // 8 decimals
/** Every ISO 4217 code the runtime knows (ICU's list). */
const ISO_4217 = new Set(Intl.supportedValuesOf('currency'));

/** Normalises a currency code ("usd " → "USD"); throws MoneyError for anything that isn't ISO 4217. */
export function normaliseCurrency(code: string): string {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c) || !ISO_4217.has(c)) {
    throw new MoneyError(`"${code}" is not an ISO 4217 currency code.`);
  }
  return c;
}

/** "0.92" → 92_000_000n (rate × 10^8). Throws MoneyError for a bad or zero rate. */
export function parseRate(value: string): bigint {
  const v = value.trim();
  if (!RATE_RE.test(v)) throw new MoneyError(`"${value}" is not a valid exchange rate.`);
  const [whole = '0', frac = ''] = v.split('.');
  const scaled = BigInt(whole) * RATE_SCALE + BigInt(frac.padEnd(8, '0'));
  if (scaled === 0n) throw new MoneyError('Exchange rate must be greater than zero.');
  return scaled;
}

/** 92_000_000n → "0.92" (trailing zeros trimmed). */
export function formatRate(scaled: bigint): string {
  const whole = scaled / RATE_SCALE;
  const frac = (scaled % RATE_SCALE).toString().padStart(8, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/** Cents × rate, rounded half away from zero. */
export function convertCents(cents: number, rate: string): number {
  const scaled = parseRate(rate);
  const product = BigInt(Math.abs(cents)) * scaled;
  const rounded = (product + RATE_SCALE / 2n) / RATE_SCALE;
  const result = Number(rounded);
  return cents < 0 ? -result : result;
}

/**
 * Re-expresses per-person shares (in the expense's currency) in the trip currency so that they
 * add up exactly to `tripCents`, in proportion to the original shares.
 */
export function convertShares(shares: Share[], tripCents: number): Share[] {
  const weights = shares.map((s) => s.cents);
  if (weights.reduce((a, b) => a + b, 0) <= 0) return shares.map((s) => ({ ...s, cents: 0 }));
  return apportion(
    tripCents,
    shares.map((s) => s.userId),
    weights,
  );
}

export interface FxRate {
  /** Decimal string: trip-currency units per unit of `from`. */
  rate: string;
  /** "YYYY-MM-DD": the day the rate was published (the nearest working day before `date`). */
  date: string;
}

export interface RatesClient {
  /** The rate for `date` ("YYYY-MM-DD"), or null when the source doesn't know the currency. */
  rate(from: string, to: string, date: string): Promise<FxRate | null>;
}

const BASE = 'https://api.frankfurter.dev/v1';
const TIMEOUT_MS = 4000;

/**
 * European Central Bank reference rates through Frankfurter (free, no key). Only about 30
 * currencies are covered; for the rest the person adding the expense types the rate.
 * Results are cached per process: a published day's rate never changes.
 */
export function frankfurterRates(fetchImpl: typeof fetch = fetch): RatesClient {
  const cache = new Map<string, Promise<FxRate | null>>();
  const load = async (from: string, to: string, date: string): Promise<FxRate | null> => {
    const url = `${BASE}/${date}?base=${from}&symbols=${to}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 404 || res.status === 422) return null;
    if (!res.ok) throw new Error(`Exchange rate lookup failed (${res.status})`);
    const body = (await res.json()) as { date?: string; rates?: Record<string, number> };
    const value = body.rates?.[to];
    if (typeof value !== 'number' || !(value > 0)) return null;
    // The API sends at most 5 significant decimals; fixing to 8 keeps the string exact.
    return { rate: formatRate(parseRate(value.toFixed(8))), date: body.date ?? date };
  };
  return {
    async rate(from, to, date) {
      if (from === to) return { rate: '1', date };
      const key = `${from}:${to}:${date}`;
      let hit = cache.get(key);
      if (!hit) {
        if (cache.size > 1000) cache.clear();
        hit = load(from, to, date);
        cache.set(key, hit);
        hit.catch(() => cache.delete(key)); // don't keep failures
      }
      return hit;
    },
  };
}
