/**
 * Editing expenses and the trip budget, end to end against the seeded database (exchange rates
 * from a fake). Run with:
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

describe.runIf(run)('Editing expenses and the budget', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let members: string[] = [];
  const created: string[] = [];

  const fakeFetch = (async (input: string | URL | Request) => {
    const base = new URL(String(input)).searchParams.get('base');
    const rates: Record<string, number> = { USD: 0.92, GBP: 1.17 };
    if (!base || !rates[base]) return new Response('{}', { status: 404 });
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

  const FIELDS = `id description category amount currency exchangeRate tripAmount splitMethod
    spentAt paidBy { id } splits { amount percent user { id } }`;
  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { ${FIELDS} } }`;
  const UPDATE = `mutation($i: UpdateExpenseInput!) { updateExpense(input: $i) { ${FIELDS} } }`;
  const BUDGET = `mutation($t: ID!, $b: String) { setTripBudget(tripId: $t, budget: $b) { budget } }`;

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
    await db.trip.update({ where: { id: tripId }, data: { budget: null } });
    await server.stop();
    await db.$disconnect();
  });

  it('replaces every field and the split, and keeps the percentages given', async () => {
    const [a, b, c] = members as [string, string, string];
    const added = await gql(ADD, {
      i: {
        tripId,
        description: 'Edit test: taxi',
        category: 'Transport',
        amount: '30.00',
        paidById: a,
        splitMethod: 'EQUAL',
        splits: [{ userId: a }, { userId: b }, { userId: c }],
        spentAt: '2026-12-10T12:00:00.000Z',
      },
    });
    expect(added.errors).toBeUndefined();
    const id = added.data.addExpense.id;
    created.push(id);

    const edited = await gql(UPDATE, {
      i: {
        id,
        description: '  Edit test: dinner ',
        category: 'Food',
        amount: '80',
        paidById: b,
        splitMethod: 'PERCENT',
        splits: [
          { userId: a, value: '62.5' },
          { userId: b, value: '37.5' },
        ],
        spentAt: '2026-12-11T12:00:00.000Z',
      },
    });
    expect(edited.errors).toBeUndefined();
    expect(edited.data.updateExpense).toMatchObject({
      id,
      description: 'Edit test: dinner',
      category: 'Food',
      amount: '80.00',
      tripAmount: '80.00',
      splitMethod: 'PERCENT',
      paidBy: { id: b },
      spentAt: '2026-12-11T12:00:00.000Z',
    });
    const splits = edited.data.updateExpense.splits as {
      amount: string;
      percent: string;
      user: { id: string };
    }[];
    expect(splits.map((s) => [s.user.id, s.amount, s.percent]).sort()).toEqual(
      [
        [a, '50.00', '62.5'],
        [b, '30.00', '37.5'],
      ].sort(),
    );
  });

  it('keeps a saved rate unless the currency or day changes', async () => {
    const [a] = members as [string];
    const base = {
      description: 'Edit test: museum',
      paidById: a,
      splitMethod: 'EQUAL',
      splits: [{ userId: a }],
    };
    const added = await gql(ADD, {
      i: {
        ...base,
        tripId,
        amount: '10.00',
        currency: 'USD',
        exchangeRate: '0.95',
        spentAt: '2026-12-10T12:00:00.000Z',
      },
    });
    expect(added.errors).toBeUndefined();
    const id = added.data.addExpense.id;
    created.push(id);

    // Same currency and day, no rate given: the typed-in 0.95 stays.
    const kept = await gql(UPDATE, {
      i: { ...base, id, amount: '20.00', currency: 'USD', spentAt: '2026-12-10T12:00:00.000Z' },
    });
    expect(kept.errors).toBeUndefined();
    expect(kept.data.updateExpense).toMatchObject({ exchangeRate: '0.95', tripAmount: '19.00' });

    // Another currency: the day's reference rate.
    const moved = await gql(UPDATE, {
      i: { ...base, id, amount: '20.00', currency: 'GBP', spentAt: '2026-12-10T12:00:00.000Z' },
    });
    expect(moved.data.updateExpense).toMatchObject({ exchangeRate: '1.17', tripAmount: '23.40' });

    // Back to the trip's currency: a rate of 1.
    const home = await gql(UPDATE, {
      i: { ...base, id, amount: '20.00', currency: 'EUR', spentAt: '2026-12-10T12:00:00.000Z' },
    });
    expect(home.data.updateExpense).toMatchObject({ exchangeRate: '1', tripAmount: '20.00' });
  });

  it("won't edit a recorded payment or a missing expense", async () => {
    const [a, b] = members as [string, string];
    const paid = await gql(ADD, {
      i: {
        tripId,
        description: 'Edit test: settle',
        category: 'Settlement',
        amount: '5.00',
        paidById: a,
        splitMethod: 'EXACT',
        splits: [{ userId: b, value: '5.00' }],
      },
    });
    created.push(paid.data.addExpense.id);
    const input = {
      description: 'x',
      amount: '6.00',
      paidById: a,
      splitMethod: 'EXACT',
      splits: [{ userId: b, value: '6.00' }],
    };
    const res = await gql(UPDATE, { i: { ...input, id: paid.data.addExpense.id } });
    expect(res.errors?.[0]?.message).toContain("can't be edited");
    const missing = await gql(UPDATE, {
      i: { ...input, id: '00000000-0000-0000-0000-000000000000' },
    });
    expect(missing.errors?.[0]?.message).toBe('Expense not found');
  });

  it('sets, reports and removes the budget', async () => {
    const SUMMARY = `query($id: ID!) { trip(id: $id) { budget
      expenses { tripAmount excludeFromBudget } expenseSummary { total
      budget { total spent remaining daysLeft perDay leftToday } } } }`;

    expect((await gql(BUDGET, { t: tripId, b: '0' })).errors?.[0]?.message).toContain(
      'more than zero',
    );
    expect((await gql(BUDGET, { t: tripId, b: 'lots' })).errors?.[0]?.message).toContain(
      'like 1500',
    );

    const set = await gql(BUDGET, { t: tripId, b: '2500' });
    expect(set.errors).toBeUndefined();
    expect(set.data.setTripBudget.budget).toBe('2500.00');

    const t = (await gql(SUMMARY, { id: tripId })).data.trip;
    expect(t.budget).toBe('2500.00');
    const s = t.expenseSummary.budget;
    expect(s.total).toBe('2500.00');
    // The seeded flight is left out of the budget, so the budget counts less than the total.
    const outOfBudget = t.expenses
      .filter((e: { excludeFromBudget: boolean }) => e.excludeFromBudget)
      .reduce((sum: number, e: { tripAmount: string }) => sum + Number(e.tripAmount), 0);
    expect(outOfBudget).toBeGreaterThan(0);
    expect(Number(s.spent)).toBeCloseTo(Number(t.expenseSummary.total) - outOfBudget, 2);
    expect(Number(s.remaining)).toBeCloseTo(2500 - Number(s.spent), 2);
    expect(Number.isInteger(s.daysLeft)).toBe(true);

    const cleared = await gql(BUDGET, { t: tripId, b: null });
    expect(cleared.data.setTripBudget.budget).toBeNull();
    const after = (await gql(SUMMARY, { id: tripId })).data.trip;
    expect(after.expenseSummary.budget).toBeNull();
  });
});
