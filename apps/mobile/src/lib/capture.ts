/**
 * Capture rules (GLOSSARY: captured payment, To review): what to do with a Google Wallet
 * notification. Plain TypeScript with no React or native imports, so the screens, the headless
 * capture task and the tests all run the same rules.
 */

import { parseCents } from './shared';

/** A notification as the phone posted it: Wallet puts the merchant in the title. */
export interface WalletNotification {
  title: string;
  text: string;
  /** When it was posted (ISO instant). */
  postedAt: string;
  /**
   * Android's key for the notification (StatusBarNotification.key). Wallet updates a notification
   * in place under the same key: the update replaces the captured payment it made, if unanswered.
   */
  notificationKey?: string;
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
  /** It looks like a payment (a card, and an amount or a payment word) but can't be read. */
  | { kind: 'unreadable'; postedAt: string }
  | { kind: 'ignore' };

/**
 * Refunds, declines, reversals and balances are not spending, in English or Hebrew (החזר refund,
 * זיכוי credit, נדחה declined, בוטל cancelled, נכשל failed, לא הושלם not completed, יתרה balance).
 * Hebrew has no word boundaries in `\b`, and its words take prefixes (ה, ו, ש), so they match inside.
 */
const NOT_SPENDING = [
  /\b(refund(ed)?|declined|failed|reversed|cancell?ed|not completed|balance)\b/i,
  /החזר|הוחזר|זיכוי|זוכה|נדח|בוטל|ביטול|נכשל|לא הושלמ|יתרה|יתרת/,
];

/** Direction marks the phone wraps right-to-left text in (LRM, RLM, embeddings, isolates). */
const DIRECTION_MARKS = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;

/** Hebrew writes the shekel as a word too: ש"ח, ש״ח, ש'ח (with either kind of quote). */
const SHEKEL_WORD = /ש["״'׳]{1,2}ח/g;

/** A notification's text as the rules read it: no direction marks, the shekel as "₪". */
const plain = (written: string) =>
  written.replace(DIRECTION_MARKS, '').replace(SHEKEL_WORD, '₪').trim();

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

/** A card named in the text: "•••• 4242", "4242 ••••" (right to left), "ending in 4242". */
const CARD = /[•*·]{2,}\s?\d{2,4}|\d{4}\s?[•*·]{2,}|ending in \d{4}|מסתיים ב-?\s?\d{4}/gi;

/** Words a payment's text has even when its amount can't be read (שולם paid, רכישה purchase…). */
const PAYMENT_WORDS = /\b(paid|payment|purchase|charged|spent)\b|שולם|תשלום|רכישה|חויב|חיוב|עסקה/i;

/**
 * Wallet's other notifications about a card: added, ready, expiring, updated, offers and points
 * (נוסף added, מוכן ready, תוקף expiry, עודכן updated, הטבה offer, נקודות points…).
 */
const ABOUT_THE_CARD = [
  /\b(ready|added|set ?up|verif\w*|expir\w*|updated?|activat\w*|suspend\w*|remov\w*|replac\w*|offers?|rewards?|points|pass|ticket|security|lock\w*)\b/i,
  /נוסף|הוסף|מוכן|הגדר|אימות|לאמת|אומת|תוקף|יפוג|עודכן|עדכן|הופעל|הפעל|הושעה|הוסר|הסר|הוחלף|הטבה|נקודות/,
];

/** Wallet itself as the title: its own news, never a payment (payments carry the merchant). */
const WALLET_TITLE = /^(google\s*)?(wallet|pay)$|^ארנק\b/i;

/**
 * A Wallet notification that names a card and an amount or a payment word but can't be read is
 * still a payment: it goes to To review with only its time rather than getting lost. Anything about
 * the card itself (added, ready, expiring, offers) or titled by Wallet itself never is.
 */
function looksLikePayment(title: string, text: string): boolean {
  if (WALLET_TITLE.test(title)) return false;
  if (!text.match(CARD)) return false;
  if (ABOUT_THE_CARD.some((words) => words.test(text))) return false;
  return /\d/.test(text.replace(CARD, '')) || PAYMENT_WORDS.test(text);
}

/**
 * Reads a Wallet notification in English or Hebrew: a payment's amount, currency and merchant;
 * `unreadable` for a payment it can't read; `ignore` for anything else.
 */
export function readWalletNotification(n: WalletNotification): WalletReading {
  const title = plain(n.title);
  const text = plain(n.text);
  const all = `${title}\n${text}`;
  if (NOT_SPENDING.some((words) => words.test(all))) return { kind: 'ignore' };
  const merchant = title;
  for (const pattern of AMOUNT_PATTERNS) {
    const found = pattern.exec(text);
    const amount = found?.groups && decimalOf(found.groups.number!);
    if (found?.groups && amount && merchant)
      return { kind: 'payment', amount, money: found.groups.money!, merchant };
  }
  return looksLikePayment(title, text)
    ? { kind: 'unreadable', postedAt: n.postedAt }
    : { kind: 'ignore' };
}

/** A trip as the phone keeps it for capture, so a payment can be placed without the network. */
export interface CaptureTrip {
  id: string;
  /** For asking "Which trip?" and the after-trip reminder; absent in a copy kept before names were. */
  name?: string;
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
  /**
   * Auto-confirm (this phone's "Confirm each payment automatically"): a payment that could be filed
   * in one tap is filed straight away as the suggestion instead of asked about.
   */
  autoConfirm?: boolean;
  /**
   * The trips were loaded from Nislope at least once since sign-in, so a trip missing from them
   * was deleted or left (its captured payments can go). Kept by the store until sign-out.
   */
  refreshed?: boolean;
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
  /** Decimal string in `currency`; "" for a payment that couldn't be read. */
  amount: string;
  /** ISO code; null when the symbol could be several currencies. */
  currency: string | null;
  category: Category;
  /** The merchant; "" for a payment that couldn't be read. */
  description: string;
  /** The trip-local day it was paid, "YYYY-MM-DD". */
  date: string;
  /** When `currency` is null: the currencies its symbol could be, likeliest first. */
  currencies?: readonly string[];
  /**
   * `personal` is my last choice at this merchant on this trip ("Last time here: Shared"), not
   * the Personal default. Absent on payments captured before it was kept.
   */
  remembered?: boolean;
}

/** Why a captured payment waits in To review instead of being offered for one-tap filing. */
export type ReviewReason = 'unclearCurrency' | 'overlappingTrips' | 'unreadable';

/**
 * Where a notification goes: nowhere; a question of which trip it was on (trips that overlap on
 * the day it was paid, in date order); To review (with the reason); a confirmation offering the
 * suggestion; or, with auto-confirm on, filed straight away as the suggestion (`autoFile`). Only a
 * payment that could be filed in one tap is ever auto-filed: unclear currencies, unreadable
 * payments and overlapping trips wait for me.
 */
export type Placement =
  | { kind: 'ignore' }
  | { kind: 'askTrip'; tripIds: string[] }
  | { kind: 'toReview'; tripId: string; reason: ReviewReason; suggestion: Suggestion }
  | { kind: 'confirm'; tripId: string; suggestion: Suggestion }
  | { kind: 'autoFile'; tripId: string; suggestion: Suggestion };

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

/** The currencies an unclear symbol could be: the trip's and home currency first when they fit. */
function currencyChoices(money: string, trip: CaptureTrip, homeCurrency: string | null) {
  const users = SYMBOL_CURRENCIES[money] ?? [];
  const first = [trip.currency, homeCurrency].filter((c): c is string => !!c && users.includes(c));
  return [...new Set([...first, ...users])];
}

/** "YYYY-MM-DD" of an instant in a time zone (UTC for an unknown zone). */
function dayIn(timeZone: string, instant: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

/** Whether a trip is on at an instant: its dates hold that day in the trip's own time zone. */
export function isTripOn(
  trip: Pick<CaptureTrip, 'startDate' | 'endDate' | 'timeZone'>,
  at: Date,
): boolean {
  const day = dayIn(trip.timeZone, at.toISOString());
  return day >= trip.startDate && day <= trip.endDate;
}

/** An unreadable payment's suggestion: only the day it was paid, the rest for the form. */
const unread = (trip: CaptureTrip, n: WalletNotification): Suggestion => ({
  personal: true,
  amount: '',
  currency: null,
  category: 'Other',
  description: '',
  date: dayIn(trip.timeZone, n.postedAt),
});

/**
 * Places a Wallet notification: the trip whose dates (in its own time zone) hold the payment, the
 * currency, and the suggested filing. Payments outside every trip, and anything that isn't a
 * payment, are ignored. When trips overlap on that day it asks which one (`askTrip`) rather than
 * guess; `chosenTrip` is the answer, and places it on that trip alone. A payment that can't be read
 * waits in To review with only its date.
 */
export function placeCapture(
  n: WalletNotification,
  context: CaptureContext,
  chosenTrip?: string,
): Placement {
  const reading = readWalletNotification(n);
  if (reading.kind === 'ignore') return reading;
  const trips = context.trips
    .filter((t) => chosenTrip === undefined || t.id === chosenTrip)
    .filter((t) => {
      const day = dayIn(t.timeZone, n.postedAt);
      return day >= t.startDate && day <= t.endDate;
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const trip = trips[0];
  if (!trip) return { kind: 'ignore' };
  if (trips.length > 1) return { kind: 'askTrip', tripIds: trips.map((t) => t.id) };
  if (reading.kind === 'unreadable')
    return { kind: 'toReview', tripId: trip.id, reason: 'unreadable', suggestion: unread(trip, n) };
  const currency = currencyOf(reading.money, trip, context.homeCurrency);
  const currencies = currency
    ? undefined
    : currencyChoices(reading.money, trip, context.homeCurrency);
  // My last choice at this merchant on this trip, else Personal; viewers only add personal ones.
  const remembered = recall(context.memory, trip.id, reading.merchant);
  const viewer = trip.role === 'VIEWER';
  const suggestion: Suggestion = {
    personal: viewer || (remembered?.personal ?? true),
    amount: reading.amount,
    currency,
    category: guessCategory(reading.merchant, remembered),
    description: reading.merchant,
    date: dayIn(trip.timeZone, n.postedAt),
    ...(currencies && { currencies }),
    ...(remembered && (!viewer || remembered.personal) && { remembered: true }),
  };
  if (!currency)
    return { kind: 'toReview', tripId: trip.id, reason: 'unclearCurrency', suggestion };
  return { kind: context.autoConfirm ? 'autoFile' : 'confirm', tripId: trip.id, suggestion };
}

/** An expense as the API sends it, as far as the duplicate check reads it. */
export interface KnownExpense {
  /** Decimal string in `currency`. */
  amount: string;
  currency: string;
  /** `amount` in the trip's currency (decimal string). */
  tripAmount: string;
  /** Noon UTC on its calendar day, as every form files it. */
  spentAt: string;
  isSettlement: boolean;
  paidBy: { id: string };
  /** My share in `currency`; "0.00" when I'm not in it. */
  viewerShare: string;
}

/** Two decimal strings of money ("23.4", "23.40") are the same amount, compared in whole cents. */
export function sameMoney(a: string, b: string): boolean {
  const cents = parseCents(a);
  return cents !== null && cents === parseCents(b);
}

/**
 * Whether I seem to have added this payment already: an expense I paid or have a share in, of the
 * same amount (in the currency it was paid in, or in the trip's currency), on the same day. Asked
 * right before filing, so "Looks like you already added this" can offer Skip or Add anyway, naming
 * the expense it matches (returned; null when there's none).
 */
export function isLikelyDuplicate<E extends KnownExpense>(
  payment: Pick<Suggestion, 'amount' | 'currency' | 'date'>,
  expenses: readonly E[],
  { viewerId, tripCurrency }: { viewerId: string; tripCurrency: string },
): E | null {
  if (!payment.currency || !payment.amount) return null;
  const match = expenses.find(
    (e) =>
      !e.isSettlement &&
      (e.paidBy.id === viewerId || (parseCents(e.viewerShare) ?? 0) > 0) &&
      e.spentAt.slice(0, 10) === payment.date &&
      ((e.currency === payment.currency && sameMoney(e.amount, payment.amount)) ||
        (payment.currency === tripCurrency && sameMoney(e.tripAmount, payment.amount))),
  );
  return match ?? null;
}
