/**
 * Capture rules (GLOSSARY: captured payment, To review): what to do with a Google Wallet
 * notification. Plain TypeScript with no React or native imports, so the screens, the headless
 * capture task and the tests all run the same rules.
 */

/** A notification as the phone posted it: Wallet puts the merchant in the title. */
export interface WalletNotification {
  title: string;
  text: string;
  /** When it was posted (ISO instant). */
  postedAt: string;
}

/** What a Wallet notification says: a payment, or nothing to capture. */
export type WalletReading =
  | {
      kind: 'payment';
      /** Decimal string, e.g. "23.40". */
      amount: string;
      /** The currency as written: a symbol ("€", "$") or an ISO code ("EUR"). */
      money: string;
      merchant: string;
    }
  | { kind: 'ignore' };

/** Refunds, declines and reversals are not spending. */
const NOT_SPENDING = /\b(refund(ed)?|declined|failed|reversed|cancell?ed|not completed)\b/i;

/** "€23.40", "23,40 €", "US$12", "EUR 1,234.50", "12.00 USD". */
const SYMBOL = String.raw`(?:[A-Z]{1,3}\$|[€£₪¥₹₩฿₫₱₺$]|R\$|zł|Kč|kr|Ft|CHF)`;
const NUMBER = String.raw`\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const CODE = String.raw`[A-Z]{3}`;
const AMOUNT_PATTERNS = [
  new RegExp(String.raw`(?<money>${SYMBOL})\s?(?<number>${NUMBER})`),
  new RegExp(String.raw`(?<number>${NUMBER})\s?(?<money>${SYMBOL})`),
  new RegExp(String.raw`\b(?<money>${CODE})\s?(?<number>${NUMBER})`),
  new RegExp(String.raw`(?<number>${NUMBER})\s?(?<money>${CODE})\b`),
];

/** "1,234.50", "1.234,50", "23,40", "1 234" → "1234.50", "1234.50", "23.40", "1234.00". */
function decimalOf(written: string): string | null {
  const plain = written.replace(/\s/g, '');
  const cents = /[.,](\d{1,2})$/.exec(plain);
  const whole = (cents ? plain.slice(0, -cents[0].length) : plain).replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole)) return null;
  const value = `${Number(whole)}.${(cents?.[1] ?? '').padEnd(2, '0')}`;
  return Number(value) > 0 ? value : null;
}

/** Reads a Wallet notification: a payment's amount, currency and merchant, or `ignore`. */
export function readWalletNotification(n: WalletNotification): WalletReading {
  const all = `${n.title}\n${n.text}`;
  if (NOT_SPENDING.test(all)) return { kind: 'ignore' };
  const merchant = n.title.trim();
  for (const pattern of AMOUNT_PATTERNS) {
    const found = pattern.exec(n.text);
    const amount = found?.groups && decimalOf(found.groups.number!);
    if (found?.groups && amount && merchant)
      return { kind: 'payment', amount, money: found.groups.money!, merchant };
  }
  return { kind: 'ignore' };
}

/** A trip as the phone keeps it for capture, so a payment can be placed without the network. */
export interface CaptureTrip {
  id: string;
  /** "YYYY-MM-DD", in the trip's own time zone. */
  startDate: string;
  endDate: string;
  timeZone: string;
  currency: string;
  role: 'OWNER' | 'EDITOR' | 'VIEWER';
}

/** What the phone knows when a payment comes in. */
export interface CaptureContext {
  trips: readonly CaptureTrip[];
  homeCurrency: string | null;
  /** My last choice at each merchant on each trip (rememberChoice); none yet when absent. */
  memory?: MerchantMemory;
}

/** What I last filed a payment at a merchant as, on one trip. */
export interface MerchantChoice {
  personal: boolean;
  category: Category;
}

/** Last choices by trip + merchant, kept on the phone only (keys from rememberChoice). */
export type MerchantMemory = Readonly<Record<string, MerchantChoice>>;

/** "Café  Roma " and "CAFÉ ROMA" are the same merchant. */
const memoryKey = (tripId: string, merchant: string) =>
  `${tripId}|${merchant.trim().replace(/\s+/g, ' ').toLocaleLowerCase()}`;

/** My last choice at this merchant on this trip, if I've filed a payment there. */
export function recall(
  memory: MerchantMemory | undefined,
  tripId: string,
  merchant: string,
): MerchantChoice | undefined {
  return memory?.[memoryKey(tripId, merchant)];
}

/** The memory with this filing as the last choice at the merchant on the trip. */
export function rememberChoice(
  memory: MerchantMemory,
  tripId: string,
  merchant: string,
  choice: MerchantChoice,
): MerchantMemory {
  return { ...memory, [memoryKey(tripId, merchant)]: choice };
}

/** What a captured payment would be filed as: the confirmation's first choice and the form's start. */
export interface Suggestion {
  personal: boolean;
  /** Decimal string in `currency`. */
  amount: string;
  /** ISO code; null when the symbol could be several currencies. */
  currency: string | null;
  category: Category;
  description: string;
  /** The trip-local day it was paid, "YYYY-MM-DD". */
  date: string;
}

/** Why a captured payment waits in To review instead of being offered for one-tap filing. */
export type ReviewReason = 'unclearCurrency' | 'overlappingTrips';

/**
 * Where a notification goes: nowhere, To review (with the reason), or a confirmation offering
 * the suggestion. Later rules add `autoFile` (auto-confirm) and `askTrip` (overlapping trips).
 */
export type Placement =
  | { kind: 'ignore' }
  | { kind: 'toReview'; tripId: string; reason: ReviewReason; suggestion: Suggestion }
  | { kind: 'confirm'; tripId: string; suggestion: Suggestion };

/** The expense categories the form offers (ExpenseForm). */
export type Category = 'Food' | 'Stay' | 'Transport' | 'Activities' | 'Other';

const KEYWORDS: [Category, RegExp][] = [
  [
    'Food',
    /caf[eé]|coffee|restaurant|restaurante|taberna|tasca|bar\b|bakery|padaria|pastelaria|pizz|burger|food|sushi|bistro|diner|kitchen|grill|deli|market|mercado|supermerc|pingo doce|continente|lidl|aldi|carrefour/i,
  ],
  [
    'Transport',
    /taxi|uber|bolt|lyft|cabify|metro|train|rail|comboio|\bcp\b|bus|airline|airways|ryanair|easyjet|tap air|fuel|petrol|gas station|galp|parking|ferry|scooter/i,
  ],
  ['Stay', /hotel|hostel|airbnb|booking\.com|inn\b|guest ?house|apartment|resort|pousada/i],
  [
    'Activities',
    /museu|museum|tour|ticket|tickets|palace|pal[aá]cio|castle|castelo|park|zoo|aquarium|oceanário|gallery|cinema|theat|concert|show/i,
  ],
];

/** The categories, for checking a category typed elsewhere (the form) before remembering it. */
export const CATEGORIES: readonly Category[] = ['Food', 'Stay', 'Transport', 'Activities', 'Other'];

/**
 * The category for a merchant: my last one there (`remembered`), else what its name suggests by
 * keywords, else Other. Nothing leaves the phone.
 */
export function guessCategory(merchant: string, remembered?: MerchantChoice): Category {
  if (remembered) return remembered.category;
  return KEYWORDS.find(([, words]) => words.test(merchant))?.[0] ?? 'Other';
}

/** Currencies that write their amounts with each symbol ("$" is many dollars). */
const SYMBOL_CURRENCIES: Record<string, readonly string[]> = {
  '€': ['EUR'],
  '£': ['GBP'],
  '₪': ['ILS'],
  '¥': ['JPY', 'CNY'],
  '₹': ['INR'],
  '₩': ['KRW'],
  '฿': ['THB'],
  '₫': ['VND'],
  '₱': ['PHP'],
  '₺': ['TRY'],
  $: ['USD', 'CAD', 'AUD', 'NZD', 'MXN', 'SGD', 'HKD', 'ARS', 'CLP', 'COP', 'TWD'],
  US$: ['USD'],
  CA$: ['CAD'],
  C$: ['CAD'],
  A$: ['AUD'],
  AU$: ['AUD'],
  NZ$: ['NZD'],
  HK$: ['HKD'],
  S$: ['SGD'],
  MX$: ['MXN'],
  R$: ['BRL'],
  zł: ['PLN'],
  Kč: ['CZK'],
  kr: ['SEK', 'NOK', 'DKK', 'ISK'],
  Ft: ['HUF'],
  CHF: ['CHF'],
};

/**
 * The currency a payment was in: an ISO code as written; for a symbol, the trip's currency when
 * it uses that symbol, then the home currency, then the one currency that uses it. Null when the
 * symbol could be several.
 */
function currencyOf(money: string, trip: CaptureTrip, homeCurrency: string | null) {
  const users = SYMBOL_CURRENCIES[money];
  if (!users) return /^[A-Z]{3}$/.test(money) ? money : null;
  if (users.includes(trip.currency)) return trip.currency;
  if (homeCurrency && users.includes(homeCurrency)) return homeCurrency;
  return users.length === 1 ? users[0]! : null;
}

/** "YYYY-MM-DD" of an instant in a time zone (UTC for an unknown zone). */
function dayIn(timeZone: string, instant: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

/**
 * Places a Wallet notification: the trip whose dates (in its own time zone) hold the payment, the
 * currency, and the suggested filing. Payments outside every trip, and anything that isn't a
 * payment, are ignored.
 */
export function placeCapture(n: WalletNotification, context: CaptureContext): Placement {
  const reading = readWalletNotification(n);
  if (reading.kind === 'ignore') return reading;
  const trips = context.trips
    .filter((t) => {
      const day = dayIn(t.timeZone, n.postedAt);
      return day >= t.startDate && day <= t.endDate;
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const trip = trips[0];
  if (!trip) return { kind: 'ignore' };
  const currency = currencyOf(reading.money, trip, context.homeCurrency);
  // My last choice at this merchant on this trip, else Personal; viewers only add personal ones.
  const remembered = recall(context.memory, trip.id, reading.merchant);
  const suggestion: Suggestion = {
    personal: trip.role === 'VIEWER' || (remembered?.personal ?? true),
    amount: reading.amount,
    currency,
    category: guessCategory(reading.merchant, remembered),
    description: reading.merchant,
    date: dayIn(trip.timeZone, n.postedAt),
  };
  if (trips.length > 1)
    return { kind: 'toReview', tripId: trip.id, reason: 'overlappingTrips', suggestion };
  if (!currency)
    return { kind: 'toReview', tripId: trip.id, reason: 'unclearCurrency', suggestion };
  return { kind: 'confirm', tripId: trip.id, suggestion };
}
