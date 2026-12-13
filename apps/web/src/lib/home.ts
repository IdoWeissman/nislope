import { formatMoney, toNumber } from './format';
import { convertDecimal } from './money';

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
