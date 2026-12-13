/** Client-side cents math for live previews. The server re-validates everything. */

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

export function parseCents(value: string): number | null {
  const v = value.trim();
  if (!MONEY_RE.test(v)) return null;
  const [whole = '0', frac = ''] = v.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Equal split; leftover cents go to the first people (same rule as the API). */
export function equalShares(totalCents: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(totalCents / count);
  const rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0));
}

const RATE_RE = /^\d{1,10}(\.\d{1,8})?$/;

/** True for a rate the API accepts: positive, up to 8 decimals. */
export function isValidRate(rate: string): boolean {
  const v = rate.trim();
  return RATE_RE.test(v) && Number(v) > 0;
}

/** Cents × rate, rounded half up — the API's conversion, for the live "counts as" preview. */
export function convertCents(cents: number, rate: string): number | null {
  if (!isValidRate(rate)) return null;
  const [whole = '0', frac = ''] = rate.trim().split('.');
  const scaled = BigInt(whole) * 100_000_000n + BigInt(frac.padEnd(8, '0'));
  return Number((BigInt(cents) * scaled + 50_000_000n) / 100_000_000n);
}

/**
 * A signed decimal string ("-12.50") converted at `rate` into another currency, for showing
 * amounts in someone's home currency. Display only; null for anything that doesn't parse.
 */
export function convertDecimal(decimal: string, rate: string): string | null {
  const v = decimal.trim();
  const negative = /^[-−]/.test(v);
  const cents = parseCents(v.replace(/^[-−+]/, ''));
  if (cents === null) return null;
  const converted = convertCents(cents, rate);
  return converted === null ? null : centsToDecimal(negative ? -converted : converted);
}
