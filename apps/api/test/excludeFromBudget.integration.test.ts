/**
 * Leaving shared expenses out of the group budget, end to end against the seeded database. Run with:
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

describe.runIf(run)('Leaving an expense out of the budget', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let members: string[] = [];
  let budgetBefore: string | null = null;
  const created: string[] = [];

  const gql = async (query: string, variables: Record<string, unknown> = {}) =>
    (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string }[];
    };

  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { id excludeFromBudget } }`;
  const UPDATE = `mutation($i: UpdateExpenseInput!) {
    updateExpense(input: $i) { id excludeFromBudget } }`;
  const SUMMARY = `query($id: ID!) { trip(id: $id) {
    expenses { id excludeFromBudget }
    expenseSummary { total budget { spent remaining perDay leftToday } }
    balances { user { id } amount }
    settlements { from { id } to { id } amount } } }`;

  const summary = async () => (await gql(SUMMARY, { id: tripId })).data.trip;
  const today = () => new Date().toISOString();

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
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
    budgetBefore = trip.budget?.toFixed(2) ?? null;
    members = trip.members.map((m) => m.userId);
    await db.trip.update({ where: { id: tripId }, data: { budget: '2500.00' } });
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { id: { in: created } } });
    await db.trip.update({ where: { id: tripId }, data: { budget: budgetBefore } });
    await server.stop();
    await db.$disconnect();
  });

  const shared = (amount: string, extra: Record<string, unknown> = {}) => {
    const [a, b] = members as [string, string];
    return {
      tripId,
      description: 'Out-of-budget test: flight',
      category: 'Transport',
      amount,
      paidById: a,
      splitMethod: 'EQUAL',
      splits: [{ userId: a }, { userId: b }],
      spentAt: today(),
      ...extra,
    };
  };

  it('keeps an expense left out of the budget in the total and balances, not the budget', async () => {
    const before = await summary();

    const added = await gql(ADD, { i: shared('300.00', { excludeFromBudget: true }) });
    expect(added.errors).toBeUndefined();
    expect(added.data.addExpense.excludeFromBudget).toBe(true);
    created.push(added.data.addExpense.id);

    const after = await summary();
    expect(after.expenses.find((e: { id: string }) => e.id === added.data.addExpense.id)).toEqual({
      id: added.data.addExpense.id,
      excludeFromBudget: true,
    });
    // The total is what was spent, so it still moves...
    expect(Number(after.expenseSummary.total)).toBeCloseTo(
      Number(before.expenseSummary.total) + 300,
      2,
    );
    // ...and the split still counts in balances and settle-up...
    expect(after.balances).not.toEqual(before.balances);
    expect(after.settlements).not.toEqual(before.settlements);
    // ...but the group budget and its "left today" ignore it.
    expect(after.expenseSummary.budget).toEqual(before.expenseSummary.budget);
  });

  it('counts an expense in the budget by default, and can be switched out and back in', async () => {
    const before = await summary();
    const added = await gql(ADD, { i: shared('40.00') });
    expect(added.errors).toBeUndefined();
    expect(added.data.addExpense.excludeFromBudget).toBe(false);
    const id = added.data.addExpense.id;
    created.push(id);

    const counted = (await summary()).expenseSummary.budget;
    expect(Number(counted.spent)).toBeCloseTo(Number(before.expenseSummary.budget.spent) + 40, 2);

    const { tripId: _t, ...fields } = shared('40.00', { excludeFromBudget: true });
    const out = await gql(UPDATE, { i: { id, ...fields } });
    expect(out.errors).toBeUndefined();
    expect(out.data.updateExpense.excludeFromBudget).toBe(true);
    expect((await summary()).expenseSummary.budget).toEqual(before.expenseSummary.budget);

    // An edit that doesn't mention the flag keeps it.
    const kept = await gql(UPDATE, { i: { id, ...fields, excludeFromBudget: undefined } });
    expect(kept.data.updateExpense.excludeFromBudget).toBe(true);

    const back = await gql(UPDATE, { i: { id, ...fields, excludeFromBudget: false } });
    expect(back.data.updateExpense.excludeFromBudget).toBe(false);
    expect((await summary()).expenseSummary.budget).toEqual(counted);
  });

  it("won't leave a recorded payment out of the budget", async () => {
    const [a, b] = members as [string, string];
    const res = await gql(ADD, {
      i: {
        tripId,
        description: 'Out-of-budget test: settle',
        category: 'Settlement',
        amount: '5.00',
        paidById: a,
        splitMethod: 'EXACT',
        splits: [{ userId: b, value: '5.00' }],
        excludeFromBudget: true,
      },
    });
    if (res.data?.addExpense?.id) created.push(res.data.addExpense.id);
    expect(res.errors?.[0]?.message).toContain("can't be left out of the budget");
  });
});
