import { describe, expect, it } from 'vitest';
import {
  guessCategory,
  isLikelyDuplicate,
  isTripOn,
  placeCapture,
  readWalletNotification,
  recall,
  rememberChoice,
  type CaptureContext,
} from './capture';

// Made-up Google Wallet notifications (never real ones): the merchant is the title, the amount and
// card are the text.
const at = '2030-05-02T12:30:00.000Z';
const note = (title: string, text: string) => ({ title, text, postedAt: at });

describe('readWalletNotification', () => {
  it('reads the amount, its symbol and the merchant from an English payment', () => {
    expect(readWalletNotification(note('Café Roma', '€23.40 with Visa •••• 4242'))).toEqual({
      kind: 'payment',
      amount: '23.40',
      money: '€',
      merchant: 'Café Roma',
    });
  });

  it.each([
    ['£1,234.50 with Mastercard •••• 1111', '1234.50', '£'],
    ['23,40 € with Visa •••• 4242', '23.40', '€'],
    ['EUR 7 with Visa •••• 4242', '7.00', 'EUR'],
    ['12.00 USD with Amex •••• 0005', '12.00', 'USD'],
    ['US$9.99 with Visa •••• 4242', '9.99', 'US$'],
  ])('reads "%s" as %s %s', (text, amount, money) => {
    expect(readWalletNotification(note('Taxi Lisboa', text))).toEqual({
      kind: 'payment',
      amount,
      money,
      merchant: 'Taxi Lisboa',
    });
  });

  it.each([
    ['Refund from Café Roma', '€23.40 refunded to Visa •••• 4242'],
    ['Café Roma', 'Payment declined: €23.40 with Visa •••• 4242'],
    ['Google Wallet', 'Your card is ready to use'],
    ['Café Roma', 'Tap to see your receipt'],
  ])('ignores refunds, declines and other notifications: %s / %s', (title, text) => {
    expect(readWalletNotification(note(title, text))).toEqual({ kind: 'ignore' });
  });
});

// Made-up Hebrew Wallet notifications: the merchant is the title; the text runs right to left, so
// the phone may wrap the amount and card in direction marks (U+200E/U+200F/U+2066–U+2069).
const RLM = '\u200f';
const LRM = '\u200e';

describe('readWalletNotification in Hebrew', () => {
  it.each([
    [`${RLM}₪23.40 באמצעות Visa •••• 4242`, '23.40', '₪'],
    [`${LRM}23.40 ₪${LRM} באמצעות Mastercard •••• 1111`, '23.40', '₪'],
    [`שולם \u2066₪1,234.50\u2069 בכרטיס •••• 4242`, '1234.50', '₪'],
    ['45.90 ש"ח בכרטיס ויזה •••• 4242', '45.90', '₪'],
    ['45.90 ש״ח בכרטיס ויזה •••• 4242', '45.90', '₪'],
    [`${RLM}€8,50 באמצעות Visa •••• 4242`, '8.50', '€'],
    [`${RLM}USD 12.00 באמצעות Visa •••• 4242`, '12.00', 'USD'],
    [`${RLM}12.00 $ באמצעות Amex •••• 0005`, '12.00', '$'],
    [`${RLM}₪23.40 עם Visa •••• 4242`, '23.40', '₪'],
    [`${RLM}₪ 23.40 עם Visa •••• 4242`, '23.40', '₪'],
    [`${LRM}23.40\u00a0₪ עם Mastercard •••• 1111`, '23.40', '₪'],
    [`${RLM}23.40 ILS עם Visa •••• 4242`, '23.40', 'ILS'],
  ])('reads "%s" as %s %s', (text, amount, money) => {
    expect(readWalletNotification(note(`${RLM}קפה הגפן${RLM}`, text))).toEqual({
      kind: 'payment',
      amount,
      money,
      merchant: 'קפה הגפן',
    });
  });

  it.each([
    ['החזר מקפה הגפן', '₪23.40 הוחזרו לכרטיס Visa •••• 4242'],
    ['קפה הגפן', 'זיכוי של ₪23.40 בכרטיס •••• 4242'],
    ['קפה הגפן', 'התשלום נדחה: ₪23.40 בכרטיס •••• 4242'],
    ['קפה הגפן', 'העסקה בוטלה: ₪23.40 בכרטיס •••• 4242'],
    ['קפה הגפן', 'התשלום נכשל: ₪23.40 בכרטיס •••• 4242'],
    ['Google Wallet', 'הכרטיס Visa •••• 4242 מוכן לשימוש'],
    ['רב-קו', 'יתרה: ₪12.40'],
  ])('ignores Hebrew refunds, declines and other notifications: %s / %s', (title, text) => {
    expect(readWalletNotification(note(title, text))).toEqual({ kind: 'ignore' });
  });
});

describe('readWalletNotification: payments it cannot read', () => {
  it.each([
    ['Kiosk Sofia', '12.34 лв with Visa •••• 4242'],
    ['Kiosk Sofia', 'Paid with Visa •••• 4242'],
    ['', '€23.40 with Visa •••• 4242'],
    ['Café Roma', 'Purchase on card ending in 4242'],
    [`${RLM}קיוסק${RLM}`, `${RLM}23.40 лв באמצעות Visa •••• 4242`],
    ['קיוסק', 'שולם בכרטיס •••• 4242'],
    ['קיוסק', 'רכישה בכרטיס המסתיים ב-4242'],
  ])('keeps "%s / %s" with only its time', (title, text) => {
    expect(readWalletNotification(note(title, text))).toEqual({ kind: 'unreadable', postedAt: at });
  });

  it.each([
    ['Google Wallet', 'Visa •••• 4242 is ready to use'],
    ['Visa •••• 4242', 'Your card was added to Google Wallet'],
    ['Visa •••• 4242', 'Your card expires 05/31. Update it to keep paying'],
    ['Google Wallet', 'Payment method updated: Visa •••• 4242'],
    ['Google Wallet', 'Set up tap to pay on this phone'],
    ['Boarding pass', 'Flight TP 1234 boards at 13:30, gate 12'],
    ['Café Roma', 'You earned 40 points with your loyalty card'],
    ['Google Wallet', 'הכרטיס Visa •••• 4242 נוסף ל-Google Wallet'],
    ['ויזה •••• 4242', 'תוקף הכרטיס יפוג ב-05/31'],
    ['Google Wallet', 'אמצעי התשלום •••• 4242 עודכן'],
    ['כרטיס עלייה למטוס', 'הטיסה LY 315 ממריאה ב-13:30'],
  ])("never turns Wallet's other notifications into payments: %s / %s", (title, text) => {
    expect(readWalletNotification(note(title, text))).toEqual({ kind: 'ignore' });
  });
});

const lisbon = {
  id: 'trip-1',
  startDate: '2030-05-01',
  endDate: '2030-05-05',
  timeZone: 'Europe/Lisbon',
  currency: 'EUR',
  role: 'OWNER' as const,
};
const context = (over: Partial<CaptureContext> = {}): CaptureContext => ({
  trips: [lisbon],
  homeCurrency: 'ILS',
  ...over,
});
const paid = (text: string, merchant = 'Café Roma', postedAt = at) =>
  placeCapture({ title: merchant, text, postedAt }, context());

describe('placeCapture', () => {
  it('suggests a personal expense on the trip whose dates hold the payment', () => {
    expect(paid('€23.40 with Visa •••• 4242')).toEqual({
      kind: 'confirm',
      tripId: 'trip-1',
      suggestion: {
        personal: true,
        amount: '23.40',
        currency: 'EUR',
        category: 'Food',
        description: 'Café Roma',
        date: '2030-05-02',
      },
    });
  });

  it("chooses the trip by its dates in the trip's own time zone", () => {
    // 22:30 UTC on 5 May is already 6 May in Tokyo, still 5 May (23:30) in Lisbon.
    const late = '2030-05-05T22:30:00.000Z';
    expect(paid('€5.00', 'Kiosk', late)).toMatchObject({ kind: 'confirm', tripId: 'trip-1' });
    const tokyo = { ...lisbon, id: 'trip-2', timeZone: 'Asia/Tokyo', currency: 'JPY' };
    expect(
      placeCapture({ title: 'Kiosk', text: '¥500', postedAt: late }, context({ trips: [tokyo] })),
    ).toEqual({ kind: 'ignore' });
  });

  it('ignores payments outside every trip, and notifications that are not payments', () => {
    expect(paid('€4.00', 'Bakery', '2030-04-30T12:00:00.000Z')).toEqual({ kind: 'ignore' });
    expect(paid('€4.00', 'Bakery', '2030-05-06T12:00:00.000Z')).toEqual({ kind: 'ignore' });
    expect(paid('€4.00 refunded')).toEqual({ kind: 'ignore' });
    expect(
      placeCapture({ title: 'Café', text: '€4.00', postedAt: at }, context({ trips: [] })),
    ).toEqual({
      kind: 'ignore',
    });
  });

  it("takes the trip's currency when it uses the symbol, then the home currency", () => {
    const inCanada = context({ trips: [{ ...lisbon, currency: 'CAD' }], homeCurrency: 'USD' });
    const at$ = (text: string, ctx: CaptureContext) =>
      placeCapture({ title: 'Diner', text, postedAt: at }, ctx);
    expect(at$('$12.00', inCanada)).toMatchObject({ suggestion: { currency: 'CAD' } });
    expect(at$('$12.00', context({ homeCurrency: 'USD' }))).toMatchObject({
      suggestion: { currency: 'USD' },
    });
    expect(at$('USD 12.00', context())).toMatchObject({ suggestion: { currency: 'USD' } });
    expect(at$('£12.00', context())).toMatchObject({ suggestion: { currency: 'GBP' } });
  });

  it('keeps a payment whose symbol could be several currencies in To review', () => {
    expect(paid('$12.00', 'Diner')).toEqual({
      kind: 'toReview',
      tripId: 'trip-1',
      reason: 'unclearCurrency',
      suggestion: {
        personal: true,
        amount: '12.00',
        currency: null,
        category: 'Food',
        description: 'Diner',
        date: '2030-05-02',
        currencies: ['USD', 'CAD', 'AUD', 'NZD', 'MXN', 'SGD', 'HKD', 'ARS', 'CLP', 'COP', 'TWD'],
      },
    });
  });

  it.each([
    ['Café Roma', 'Food'],
    ['Taberna da Rua', 'Food'],
    ['UBER *TRIP', 'Transport'],
    ['Taxi Lisboa', 'Transport'],
    ['Hotel Avenida', 'Stay'],
    ['Museu do Azulejo', 'Activities'],
    ['Farmácia Central', 'Other'],
  ])('guesses the category of %s as %s', (merchant, category) => {
    expect(paid('€10.00', merchant)).toMatchObject({
      suggestion: { category, description: merchant },
    });
  });

  it('suggests Personal to editors and viewers alike (no choice remembered yet)', () => {
    const asViewer = context({ trips: [{ ...lisbon, role: 'VIEWER' }] });
    expect(placeCapture({ title: 'Café', text: '€3.00', postedAt: at }, asViewer)).toMatchObject({
      kind: 'confirm',
      suggestion: { personal: true },
    });
  });

  it('keeps a payment it cannot read in To review with only its date, on the trip by its time', () => {
    expect(paid('Paid with Visa •••• 4242', 'Kiosk')).toEqual({
      kind: 'toReview',
      tripId: 'trip-1',
      reason: 'unreadable',
      suggestion: {
        personal: true,
        amount: '',
        currency: null,
        category: 'Other',
        description: '',
        date: '2030-05-02',
      },
    });
    expect(paid('Paid with Visa •••• 4242', 'Kiosk', '2030-05-06T12:00:00.000Z')).toEqual({
      kind: 'ignore',
    });
  });

  it('asks which trip when two trips overlap on the day it was paid', () => {
    const porto = { ...lisbon, id: 'trip-0', startDate: '2030-04-28', endDate: '2030-05-02' };
    expect(
      placeCapture(
        { title: 'Café', text: '€3.00', postedAt: at },
        context({ trips: [lisbon, porto] }),
      ),
    ).toEqual({ kind: 'askTrip', tripIds: ['trip-0', 'trip-1'] });
  });

  it('asks which trip for an overlapping payment it cannot read, too', () => {
    const porto = { ...lisbon, id: 'trip-0', startDate: '2030-04-28', endDate: '2030-05-02' };
    expect(
      placeCapture(
        { title: 'Kiosk', text: 'Paid with Visa •••• 4242', postedAt: at },
        context({ trips: [lisbon, porto] }),
      ),
    ).toEqual({ kind: 'askTrip', tripIds: ['trip-0', 'trip-1'] });
  });

  it('places an overlapping payment once a trip is chosen, by that trip’s currency and memory', () => {
    const porto = { ...lisbon, id: 'trip-0', startDate: '2030-04-28', endDate: '2030-05-02' };
    const both = context({ trips: [lisbon, porto] });
    const note = { title: 'Café', text: '€3.00', postedAt: at };
    expect(placeCapture(note, both, 'trip-1')).toMatchObject({
      kind: 'confirm',
      tripId: 'trip-1',
      suggestion: { amount: '3.00', currency: 'EUR' },
    });
    expect(placeCapture(note, both, 'trip-9')).toEqual({ kind: 'ignore' });
  });
});

describe('merchant memory', () => {
  const remembering = (
    memory: CaptureContext['memory'],
    trips: CaptureContext['trips'] = [lisbon],
  ) => context({ trips, memory });

  it('suggests my last choice and category at that merchant on this trip', () => {
    const memory = rememberChoice({}, 'trip-1', 'Café Roma', {
      personal: false,
      category: 'Activities',
    });
    expect(
      placeCapture({ title: 'Café Roma', text: '€9.00', postedAt: at }, remembering(memory)),
    ).toMatchObject({
      kind: 'confirm',
      suggestion: { personal: false, category: 'Activities', remembered: true },
    });
  });

  it('says the suggestion is Personal by default, not remembered, when I never filed there', () => {
    const placed = placeCapture(
      { title: 'Café Roma', text: '€9.00', postedAt: at },
      remembering({}),
    );
    expect(placed).toMatchObject({ suggestion: { personal: true } });
    expect(placed.kind === 'confirm' && placed.suggestion.remembered).toBeFalsy();
  });

  it('recognises the merchant whatever its case and spacing', () => {
    const memory = rememberChoice({}, 'trip-1', ' CAFÉ  ROMA ', {
      personal: false,
      category: 'Other',
    });
    expect(recall(memory, 'trip-1', 'Café Roma')).toEqual({ personal: false, category: 'Other' });
  });

  it('remembers per trip: another trip at the same merchant starts from Personal and keywords', () => {
    const memory = rememberChoice({}, 'trip-9', 'Café Roma', {
      personal: false,
      category: 'Other',
    });
    expect(
      placeCapture({ title: 'Café Roma', text: '€9.00', postedAt: at }, remembering(memory)),
    ).toMatchObject({ suggestion: { personal: true, category: 'Food' } });
  });

  it('never suggests Shared to a viewer, but keeps the remembered category', () => {
    // (Personal is then the viewer's only choice, not a remembered one.)
    const memory = rememberChoice({}, 'trip-1', 'Café Roma', { personal: false, category: 'Stay' });
    expect(
      placeCapture(
        { title: 'Café Roma', text: '€9.00', postedAt: at },
        remembering(memory, [{ ...lisbon, role: 'VIEWER' }]),
      ),
    ).toMatchObject({ suggestion: { personal: true, category: 'Stay' } });
  });

  it('guesses the category from memory before keywords', () => {
    expect(guessCategory('Taxi Lisboa', { personal: true, category: 'Food' })).toBe('Food');
    expect(guessCategory('Taxi Lisboa')).toBe('Transport');
  });

  it('replaces the last choice with the newest one', () => {
    const first = rememberChoice({}, 'trip-1', 'Bolt', { personal: true, category: 'Transport' });
    const second = rememberChoice(first, 'trip-1', 'Bolt', {
      personal: false,
      category: 'Transport',
    });
    expect(recall(second, 'trip-1', 'Bolt')).toEqual({ personal: false, category: 'Transport' });
    expect(recall(first, 'trip-1', 'Bolt')).toEqual({ personal: true, category: 'Transport' });
  });
});

describe('isLikelyDuplicate', () => {
  const cafe = { amount: '23.40', currency: 'EUR', date: '2030-05-02' };
  const me = { viewerId: 'user-1', tripCurrency: 'EUR' };
  /** An expense as the API sends it: added on the form, at noon UTC on its day. */
  const expense = (change: Partial<Parameters<typeof isLikelyDuplicate>[1][number]> = {}) => ({
    amount: '23.40',
    currency: 'EUR',
    tripAmount: '23.40',
    spentAt: '2030-05-02T12:00:00.000Z',
    isSettlement: false,
    paidBy: { id: 'user-1' },
    viewerShare: '23.40',
    ...change,
  });

  it('is a duplicate when I paid an expense of the same amount on the same day', () => {
    expect(isLikelyDuplicate(cafe, [expense({ viewerShare: '0.00' })], me)).toBeTruthy();
  });

  it('returns the expense it matches, so the question can name it', () => {
    const coffee = { ...expense(), id: 'e7', description: 'Coffee' };
    expect(
      isLikelyDuplicate(cafe, [expense({ amount: '9.00', tripAmount: '9.00' }), coffee], me),
    ).toBe(coffee);
  });

  it('is a duplicate when someone else paid one I have a share in', () => {
    expect(
      isLikelyDuplicate(cafe, [expense({ paidBy: { id: 'user-2' }, viewerShare: '11.70' })], me),
    ).toBeTruthy();
  });

  it('is not when the expense is someone else’s without a share of mine', () => {
    expect(
      isLikelyDuplicate(cafe, [expense({ paidBy: { id: 'user-2' }, viewerShare: '0.00' })], me),
    ).toBeNull();
  });

  it('is not on another day, at another amount, or for a settlement', () => {
    expect(
      isLikelyDuplicate(cafe, [expense({ spentAt: '2030-05-03T12:00:00.000Z' })], me),
    ).toBeNull();
    expect(
      isLikelyDuplicate(cafe, [expense({ amount: '23.50', tripAmount: '23.50' })], me),
    ).toBeNull();
    expect(isLikelyDuplicate(cafe, [expense({ isSettlement: true })], me)).toBeNull();
    expect(isLikelyDuplicate(cafe, [], me)).toBeNull();
  });

  it('compares written amounts as numbers ("7" and "7.00")', () => {
    expect(
      isLikelyDuplicate(
        { ...cafe, amount: '7.00' },
        [expense({ amount: '7', tripAmount: '7' })],
        me,
      ),
    ).toBeTruthy();
  });

  it('matches an expense added in another currency by its amount in the trip’s currency', () => {
    // Paid €23.40 by card; I typed it as ₪95.00, which the trip counts as €23.40.
    expect(
      isLikelyDuplicate(cafe, [expense({ amount: '95.00', currency: 'ILS' })], me),
    ).toBeTruthy();
    // Paid $30 in a euro trip; added as $30 by hand.
    expect(
      isLikelyDuplicate(
        { ...cafe, amount: '30.00', currency: 'USD' },
        [expense({ amount: '30.00', currency: 'USD', tripAmount: '27.60' })],
        me,
      ),
    ).toBeTruthy();
  });

  it('cannot tell without an amount and currency (a payment the phone could not read)', () => {
    expect(isLikelyDuplicate({ ...cafe, amount: '', currency: null }, [expense()], me)).toBeNull();
  });
});

describe('placeCapture with auto-confirm on', () => {
  const auto = (over: Partial<CaptureContext> = {}) => context({ autoConfirm: true, ...over });
  const place = (text: string, ctx: CaptureContext, merchant = 'Café Roma') =>
    placeCapture({ title: merchant, text, postedAt: at }, ctx);

  it('files a payment it can read, in a known currency, as the suggestion', () => {
    expect(place('€23.40 with Visa •••• 4242', auto())).toEqual({
      kind: 'autoFile',
      tripId: 'trip-1',
      suggestion: {
        personal: true,
        amount: '23.40',
        currency: 'EUR',
        category: 'Food',
        description: 'Café Roma',
        date: '2030-05-02',
      },
    });
  });

  it('files as Shared only when I chose Shared at that merchant on this trip before', () => {
    const memory = rememberChoice({}, 'trip-1', 'Café Roma', { personal: false, category: 'Food' });
    expect(place('€23.40', auto({ memory }))).toMatchObject({
      kind: 'autoFile',
      suggestion: { personal: false },
    });
  });

  it('files a viewer’s payments as Personal, whatever was chosen at the merchant', () => {
    const memory = rememberChoice({}, 'trip-1', 'Café Roma', { personal: false, category: 'Food' });
    const viewer = auto({ memory, trips: [{ ...lisbon, role: 'VIEWER' }] });
    expect(place('€23.40', viewer)).toMatchObject({
      kind: 'autoFile',
      suggestion: { personal: true },
    });
  });

  it('keeps an unclear currency, an unreadable payment and overlapping trips for me to decide', () => {
    expect(place('$12.00', auto(), 'Diner')).toMatchObject({
      kind: 'toReview',
      reason: 'unclearCurrency',
    });
    expect(place('Paid with Visa •••• 4242', auto(), 'Kiosk')).toMatchObject({
      kind: 'toReview',
      reason: 'unreadable',
    });
    const porto = { ...lisbon, id: 'trip-2' };
    expect(place('€23.40', auto({ trips: [lisbon, porto] }))).toEqual({
      kind: 'askTrip',
      tripIds: ['trip-1', 'trip-2'],
    });
  });

  it('asks instead while auto-confirm is off', () => {
    expect(place('€23.40', context({ autoConfirm: false }))).toMatchObject({ kind: 'confirm' });
  });
});

describe('isTripOn', () => {
  const lisbon = { startDate: '2030-05-01', endDate: '2030-05-05', timeZone: 'Europe/Lisbon' };
  it('is on from its first to its last day, in the trip’s own time zone', () => {
    expect(isTripOn(lisbon, new Date('2030-05-01T00:30:00.000Z'))).toBe(true);
    expect(isTripOn(lisbon, new Date('2030-05-05T22:30:00.000Z'))).toBe(true);
  });
  it('is off before and after it', () => {
    expect(isTripOn(lisbon, new Date('2030-04-30T22:30:00.000Z'))).toBe(false);
    // Midnight after the last day in Lisbon (23:00 UTC in summer).
    expect(isTripOn(lisbon, new Date('2030-05-05T23:30:00.000Z'))).toBe(false);
  });
});
