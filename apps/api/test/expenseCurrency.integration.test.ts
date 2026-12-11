/**
 * Expenses in other currencies than the trip's, end to end against the seeded database, with the
 * exchange-rate source replaced by a fake. Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Expenses in other currencies', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let members: string[] = [];
  const rateCalls: string[] = [];
  const created: string[] = [];

  /** Frankfurter's wire format: USD and GBP are covered, anything else is a 404. */
  const fakeFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    rateCalls.push(url);
    const base = new URL(url).searchParams.get('base');
    const rates: Record<string, number> = { USD: 0.92, GBP: 1.17 };
    if (!url.startsWith('https://api.frankfurter.dev/') || !base || !rates[base]) {
      return new Response(JSON.stringify({ message: 'not found' }), { status: 404 });
    }
    return new Response(
      JSON.stringify({ amount: 1, base, date: '2026-12-09', rates: { EUR: rates[base] } }),
      { status: 200 },
    );
  }) as typeof fetch;

  const gql = async (query: string, variables: Record<string, unknown> = {}) =>
    (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string }[];
    };

  const ADD = `mutation($i: AddExpenseInput!) {
    addExpense(input: $i) { id amount currency exchangeRate tripAmount viewerShare splits { amount } }
  }`;
  const LEDGER = `query($id: ID!) { trip(id: $id) {
    expenseSummary { total }
    balances { user { id } amount }
  } }`;

  const ledger = async () => {
    const t = (await gql(LEDGER, { id: tripId })).data.trip;
    return {
      total: Number(t.expenseSummary.total),
      balances: Object.fromEntries(
        t.balances.map((b: { user: { id: string }; amount: string }) => [b.user.id, b.amount]),
      ) as Record<string, string>,
    };
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { fetch: fakeFetch, mailer: null });
    owner = request.agent(server.app);
    await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    const trip = await db.trip.findFirstOrThrow({
      where: { name: 'Lisbon with the crew' },
      include: { members: { orderBy: { joinedAt: 'asc' } } },
    });
    tripId = trip.id;
    members = trip.members.map((m) => m.userId);
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { id: { in: created } } });
    await server.stop();
    await db.$disconnect();
  });

  it('keeps old expenses in the trip currency at a rate of 1', async () => {
    const res = await gql(
      `query($id: ID!) { trip(id: $id) { currency expenses { amount currency exchangeRate tripAmount } } }`,
      { id: tripId },
    );
    expect(res.errors).toBeUndefined();
    const { currency, expenses } = res.data.trip;
    expect(currency).toBe('EUR');
    for (const e of expenses) {
      expect(e).toMatchObject({ currency: 'EUR', exchangeRate: '1', tripAmount: e.amount });
    }
  });

  it('looks up the reference rate into the trip currency', async () => {
    const res = await gql(
      `query($t: ID!) {
        usd: exchangeRate(tripId: $t, currency: "usd", date: "2026-12-10") { rate date }
        same: exchangeRate(tripId: $t, currency: "EUR") { rate }
        none: exchangeRate(tripId: $t, currency: "VND") { rate }
      }`,
      { t: tripId },
    );
    expect(res.errors).toBeUndefined();
    expect(res.data).toEqual({
      usd: { rate: '0.92', date: '2026-12-09' },
      same: { rate: '1' },
      none: null,
    });
    expect(rateCalls).toContain('https://api.frankfurter.dev/v1/2026-12-10?base=USD&symbols=EUR');
  });

  it('saves an expense in another currency and converts it for totals and balances', async () => {
    const before = await ledger();
    const [a, b] = members as [string, string];

    // $100 paid by a, split equally with b, at the day's rate (0.92) → €92.00.
    const usd = await gql(ADD, {
      i: {
        tripId,
        description: 'Currency test: boat',
        amount: '100.00',
        currency: 'usd',
        paidById: a,
        splitMethod: 'EQUAL',
        splits: [{ userId: a }, { userId: b }],
        spentAt: '2026-12-10T12:00:00.000Z',
      },
    });
    expect(usd.errors).toBeUndefined();
    created.push(usd.data.addExpense.id);
    expect(usd.data.addExpense).toMatchObject({
      amount: '100.00',
      currency: 'USD',
      exchangeRate: '0.92',
      tripAmount: '92.00',
      splits: [{ amount: '50.00' }, { amount: '50.00' }],
    });

    // ¥3,000 paid by b for a alone, with a rate typed in (VND/JPY aren't in the fake source).
    const jpy = await gql(ADD, {
      i: {
        tripId,
        description: 'Currency test: ramen',
        amount: '3000',
        currency: 'JPY',
        exchangeRate: '0.00612345',
        paidById: b,
        splitMethod: 'EXACT',
        splits: [{ userId: a, value: '3000' }],
      },
    });
    expect(jpy.errors).toBeUndefined();
    created.push(jpy.data.addExpense.id);
    expect(jpy.data.addExpense).toMatchObject({ exchangeRate: '0.00612345', tripAmount: '18.37' });

    const after = await ledger();
    expect(after.total).toBeCloseTo(before.total + 92 + 18.37, 2);
    // a: +92 paid −46 owed −18.37 owed = +27.63; b: −27.63.
    const cents = (s: string | undefined) => Math.round(Number(s ?? '0') * 100);
    expect(cents(after.balances[a]) - cents(before.balances[a])).toBe(2763);
    expect(cents(after.balances[b]) - cents(before.balances[b])).toBe(-2763);
    const sum = Object.values(after.balances).reduce((s, v) => s + cents(v), 0);
    expect(sum).toBe(0);
  });

  it('asks for a rate when none is published, and rejects unknown currencies', async () => {
    const base = {
      tripId,
      description: 'Currency test: bad',
      amount: '10.00',
      paidById: members[0],
      splitMethod: 'EQUAL',
      splits: [{ userId: members[0] }],
    };
    const noRate = await gql(ADD, { i: { ...base, currency: 'VND' } });
    expect(noRate.errors?.[0]?.message).toContain('Enter the exchange rate');
    const unknown = await gql(ADD, { i: { ...base, currency: 'ABC' } });
    expect(unknown.errors?.[0]?.message).toContain('ISO 4217');
    const badRate = await gql(ADD, { i: { ...base, currency: 'VND', exchangeRate: '0' } });
    expect(badRate.errors?.[0]?.message).toContain('greater than zero');
  });
});
