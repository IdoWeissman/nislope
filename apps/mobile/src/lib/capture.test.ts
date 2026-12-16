import { describe, expect, it } from 'vitest';
import { placeCapture, readWalletNotification, type CaptureContext } from './capture';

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

  it('keeps a payment on days when two trips overlap in To review, on the earlier trip', () => {
    const porto = { ...lisbon, id: 'trip-0', startDate: '2030-04-28', endDate: '2030-05-02' };
    expect(
      placeCapture(
        { title: 'Café', text: '€3.00', postedAt: at },
        context({ trips: [lisbon, porto] }),
      ),
    ).toMatchObject({ kind: 'toReview', tripId: 'trip-0', reason: 'overlappingTrips' });
  });
});
