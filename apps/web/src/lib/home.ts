import { formatMoney, toNumber } from './format';
import { centsToDecimal, convertDecimal, parseCents } from './money';

/** Today's rate from the trip's currency into the viewer's home currency (the API's HomeRate). */
export interface HomeRate {
  currency: string;
  rate: string;
}

/**
 * "≈ ₪730.00": a trip-currency amount in the viewer's home currency at today's rate, or null when
 * there's no home currency to show it in (rules §2 · 05 · Your currency). Shared with the app.
 */
export function inHome(
  decimal: string,
  home: HomeRate | null | undefined,
  signed = false,
): string | null {
  if (!home) return null;
  const converted = convertDecimal(decimal, home.rate);
  return converted === null ? null : `≈ ${formatMoney(toNumber(converted), home.currency, signed)}`;
}

/**
 * "≈ ₪132.36": the viewer's share of a shared expense in their home currency, the same part of
 * its home amount (at the rate of the day it was spent) as of its amount. Null when there's no
 * home currency to show, or the expense was paid in it (rules §2 · 05 · Mine tab). Shared with
 * the app.
 */
export function shareInHome(
  e: { amount: string; viewerShare: string; homeAmount?: string | null; currency: string },
  home: HomeRate | null | undefined,
): string | null {
  if (!home || !e.homeAmount || e.currency === home.currency) return null;
  const amount = parseCents(e.amount);
  const share = parseCents(e.viewerShare);
  const inHomeCents = parseCents(e.homeAmount);
  if (!amount || share === null || inHomeCents === null) return null;
  const cents = Number(
    (2n * BigInt(inHomeCents) * BigInt(share) + BigInt(amount)) / (2n * BigInt(amount)),
  );
  return `≈ ${formatMoney(toNumber(centsToDecimal(cents)), home.currency)}`;
}
