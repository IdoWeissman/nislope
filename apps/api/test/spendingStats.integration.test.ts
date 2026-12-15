/**
 * Spending stats on the Group and Mine tabs, end to end against the seeded database. Run with:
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

interface Stats {
  total: string;
  byCategory: { category: string; amount: string; percent: number }[];
}

describe.runIf(run)('Spending stats', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  /** Another member of the demo trip, for the privacy checks. */
  let maya: ReturnType<typeof request.agent>;
  let tripId = '';
  let members: string[] = [];
  let mayaId = '';
  const created: string[] = [];

  const gql = async (query: string, variables: Record<string, unknown> = {}, agent = owner) =>
    (await agent.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string }[];
    };

  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { id } }`;
  const GROUP = `query($id: ID!) { trip(id: $id) {
    expenses { category tripAmount isSettlement }
    expenseSummary { total stats { total byCategory { category amount percent } } } } }`;

  const group = async () => {
    const res = await gql(GROUP, { id: tripId });
    expect(res.errors).toBeUndefined();
    return res.data.trip as {
      expenses: { category: string; tripAmount: string; isSettlement: boolean }[];
      expenseSummary: { total: string; stats: Stats };
    };
  };
  const MINE = `query($id: ID!) { trip(id: $id) {
    myExpenses { category currency viewerShare }
    mySpending { total stats { total byCategory { category amount percent } } } } }`;
  const mine = async (agent = owner) => {
    const res = await gql(MINE, { id: tripId }, agent);
    expect(res.errors).toBeUndefined();
    return res.data.trip as {
      myExpenses: { category: string; currency: string; viewerShare: string }[];
      mySpending: { total: string; stats: Stats };
    };
  };
  const add = async (input: Record<string, unknown>, agent = owner) => {
    const res = await gql(
      ADD,
      { i: { tripId, spentAt: new Date().toISOString(), ...input } },
      agent,
    );
    expect(res.errors).toBeUndefined();
    created.push(res.data.addExpense.id);
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    owner = request.agent(server.app);
    await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    maya = request.agent(server.app);
    await maya.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'maya@nislope.app', password: 'nislope-demo' } },
    });
    const trip = await db.trip.findFirstOrThrow({
      where: { name: 'Lisbon with the crew' },
      include: { members: { orderBy: { joinedAt: 'asc' } } },
    });
    tripId = trip.id;
    members = trip.members.map((m) => m.userId);
    mayaId = (await db.user.findUniqueOrThrow({ where: { email: 'maya@nislope.app' } })).id;
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { id: { in: created } } });
    await server.stop();
    await db.$disconnect();
  });

  it("sums the Group tab's shared expenses by category, biggest first", async () => {
    const { expenses, expenseSummary } = await group();
    const cents = new Map<string, number>();
    for (const e of expenses.filter((x) => !x.isSettlement))
      cents.set(e.category, (cents.get(e.category) ?? 0) + Math.round(Number(e.tripAmount) * 100));

    const { stats } = expenseSummary;
    expect(stats.total).toBe(expenseSummary.total);
    expect(stats.byCategory.map((c) => [c.category, Math.round(Number(c.amount) * 100)])).toEqual(
      [...cents].sort((a, b) => b[1] - a[1]),
    );
    // The seeded trip: Transport (with the €640 flight left out of the budget) is the biggest.
    expect(stats.byCategory[0]).toMatchObject({ category: 'Transport' });
    expect(stats.byCategory.every((c) => /^\d+\.\d{2}$/.test(c.amount))).toBe(true);
  });

  it("leaves settlements and members' personal expenses out of the Group stats", async () => {
    const before = (await group()).expenseSummary.stats;
    const [a, b] = members as [string, string];
    await add({
      description: 'Stats test: payment',
      category: 'Settlement',
      amount: '50.00',
      paidById: a,
      splitMethod: 'EXACT',
      splits: [{ userId: b, value: '50.00' }],
    });
    await add({
      description: 'Stats test: souvenir',
      category: 'Souvenirs',
      amount: '25.00',
      personal: true,
    });
    expect((await group()).expenseSummary.stats).toEqual(before);
  });

  it('gives a custom category its own bar', async () => {
    const [a, b] = members as [string, string];
    await add({
      description: 'Stats test: surf',
      category: 'Surf lessons',
      amount: '30.00',
      paidById: a,
      splitMethod: 'EQUAL',
      splits: [{ userId: a }, { userId: b }],
    });
    const { stats } = (await group()).expenseSummary;
    expect(stats.byCategory).toContainEqual(
      expect.objectContaining({ category: 'Surf lessons', amount: '30.00' }),
    );
  });

  it("sums the Mine tab's share of each expense by category and agrees with My trip", async () => {
    const { myExpenses, mySpending } = await mine();
    // The seeded trip is all in euros, so each share is already in the trip's currency.
    expect(myExpenses.every((e) => e.currency === 'EUR')).toBe(true);
    const cents = new Map<string, number>();
    for (const e of myExpenses) {
      const share = Math.round(Number(e.viewerShare) * 100);
      if (share > 0) cents.set(e.category, (cents.get(e.category) ?? 0) + share);
    }

    const { stats } = mySpending;
    expect(stats.total).toBe(mySpending.total);
    expect(stats.byCategory.map((c) => [c.category, Math.round(Number(c.amount) * 100)])).toEqual(
      [...cents].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    );
  });

  it('counts my share of a shared expense and my personal expense whole on Mine', async () => {
    const [me] = members as [string];
    const groupBefore = (await group()).expenseSummary.stats;
    await add({
      description: 'Stats test: kayak',
      category: 'Kayak',
      amount: '90.00',
      paidById: me,
      splitMethod: 'EQUAL',
      splits: [
        { userId: me },
        { userId: mayaId },
        { userId: members.find((m) => m !== me && m !== mayaId) },
      ],
    });
    await add({
      description: 'Stats test: book',
      category: 'Books',
      amount: '12.00',
      personal: true,
    });

    const { mySpending } = await mine();
    expect(mySpending.stats.total).toBe(mySpending.total);
    expect(mySpending.stats.byCategory).toContainEqual(
      expect.objectContaining({ category: 'Kayak', amount: '30.00' }),
    );
    expect(mySpending.stats.byCategory).toContainEqual(
      expect.objectContaining({ category: 'Books', amount: '12.00' }),
    );
    const groupAfter = (await group()).expenseSummary.stats;
    expect(groupAfter.byCategory).toContainEqual(
      expect.objectContaining({ category: 'Kayak', amount: '90.00' }),
    );
    expect(groupAfter.byCategory.map((c) => c.category)).not.toContain('Books');
    expect(Number(groupAfter.total) - Number(groupBefore.total)).toBeCloseTo(90);
  });

  it("never shows one member's personal expense in another's Mine stats or the Group stats", async () => {
    const ownerBefore = (await mine()).mySpending.stats;
    const groupBefore = (await group()).expenseSummary.stats;
    await add(
      { description: 'Stats test: secret', category: 'Secret', amount: '25.00', personal: true },
      maya,
    );

    expect((await mine()).mySpending.stats).toEqual(ownerBefore);
    expect((await group()).expenseSummary.stats).toEqual(groupBefore);
    expect((await mine(maya)).mySpending.stats.byCategory).toContainEqual(
      expect.objectContaining({ category: 'Secret', amount: '25.00' }),
    );
  });

  it("leaves settlements out of both members' Mine stats", async () => {
    const [me] = members as [string];
    const ownerBefore = (await mine()).mySpending.stats;
    const mayaBefore = (await mine(maya)).mySpending.stats;
    await add({
      description: 'Stats test: paying Maya back',
      category: 'Settlement',
      amount: '40.00',
      paidById: me,
      splitMethod: 'EXACT',
      splits: [{ userId: mayaId, value: '40.00' }],
    });
    expect((await mine()).mySpending.stats).toEqual(ownerBefore);
    expect((await mine(maya)).mySpending.stats).toEqual(mayaBefore);
  });
});
