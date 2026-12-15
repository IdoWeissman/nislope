/**
 * What the trip costs one member (Trip.mySpending) and their personal budget, end to end with
 * several signed-in members of the seeded demo trip. Run with:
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

type Agent = ReturnType<typeof request.agent>;
type Result = { data?: any; errors?: { message: string; extensions?: { code?: string } }[] };

describe.runIf(run)('Personal budget and what the trip costs me', () => {
  let db: Db;
  let server: App;
  /** Noa (editor) keeps a personal budget; Maya (editor) has her own; Daniel is a viewer. */
  let noa: Agent;
  let maya: Agent;
  let daniel: Agent;
  let stranger: Agent;
  let tripId = '';
  const ids: Record<string, string> = {};

  const fakeFetch = (async (input: string | URL | Request) => {
    const base = new URL(String(input)).searchParams.get('base');
    const rates: Record<string, number> = { USD: 0.92 };
    if (!base || !rates[base]) return new Response('{}', { status: 404 });
    return new Response(
      JSON.stringify({ amount: 1, base, date: '2026-12-09', rates: { EUR: rates[base] } }),
      { status: 200 },
    );
  }) as typeof fetch;

  const gql = async (agent: Agent, query: string, variables: Record<string, unknown> = {}) =>
    (await agent.post('/graphql').send({ query, variables })).body as Result;

  const signIn = async (email: string, password = 'nislope-demo') => {
    const agent = request.agent(server.app);
    const res = await gql(
      agent,
      'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      { i: { email, password } },
    );
    expect(res.errors).toBeUndefined();
    ids[email] = res.data.signIn.user.id;
    return agent;
  };

  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { id } }`;
  const SET = `mutation($t: ID!, $b: String) { setMyBudget(tripId: $t, budget: $b) { id } }`;

  const spending = async (agent: Agent) => {
    const res = await gql(
      agent,
      `query($t: ID!) { trip(id: $t) {
        mySpending { personal groupShare total
          budget { total spent remaining daysLeft perDay leftToday } }
        expenseSummary { budget { total spent remaining perDay leftToday } }
      } }`,
      { t: tripId },
    );
    expect(res.errors).toBeUndefined();
    return res.data.trip as {
      mySpending: {
        personal: string;
        groupShare: string;
        total: string;
        budget: Record<string, string | number | null> | null;
      };
      expenseSummary: { budget: unknown };
    };
  };

  const shared = (description: string, amount: string, extra: Record<string, unknown> = {}) =>
    gql(maya, ADD, {
      i: {
        tripId,
        description,
        amount,
        paidById: ids['maya@nislope.app'],
        splitMethod: 'EQUAL',
        splits: [{ userId: ids['noa@nislope.app'] }, { userId: ids['maya@nislope.app'] }],
        spentAt: '2026-12-01T12:00:00.000Z',
        ...extra,
      },
    });

  const plus = (a: string, b: number) => (Number(a) + b).toFixed(2);

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { fetch: fakeFetch, mailer: null });
    noa = await signIn('noa@nislope.app');
    maya = await signIn('maya@nislope.app');
    daniel = await signIn('daniel@nislope.app');
    const owner = await signIn('demo@nislope.app');
    void owner;
    const trip = await db.trip.findFirstOrThrow({
      where: {
        name: 'Lisbon with the crew',
        members: { some: { userId: ids['demo@nislope.app'] } },
      },
    });
    tripId = trip.id;
    const email = `pb-stranger-${Date.now()}@example.com`;
    stranger = request.agent(server.app);
    const signedUp = await gql(
      stranger,
      'mutation($i: SignUpInput!) { signUp(input: $i) { user { id } } }',
      { i: { email, password: 'stranger-password-1', name: 'Stranger' } },
    );
    expect(signedUp.errors).toBeUndefined();
    ids.stranger = signedUp.data.signUp.user.id;
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { tripId, description: { startsWith: 'PB test' } } });
    await db.tripMember.updateMany({
      where: { tripId, userId: { in: [ids['noa@nislope.app']!, ids['maya@nislope.app']!] } },
      data: { personalBudget: null },
    });
    await db.tripMember.updateMany({
      where: { tripId, userId: ids['daniel@nislope.app'] },
      data: { personalBudget: null },
    });
    if (ids.stranger) await db.user.delete({ where: { id: ids.stranger } });
    await server.stop();
    await db.$disconnect();
  });

  it('adds personal expenses and my share of shared ones, in the trip currency', async () => {
    const before = (await spending(noa)).mySpending;
    expect(Number(before.total)).toBeCloseTo(Number(before.personal) + Number(before.groupShare));

    expect(
      (
        await gql(noa, ADD, {
          i: { tripId, description: 'PB test: souvenir', amount: '12.50', personal: true },
        })
      ).errors,
    ).toBeUndefined();
    expect((await shared('PB test: lunch for two', '40.00')).errors).toBeUndefined();
    // 100 USD at 0.92 is €92.00, half of it Noa's.
    expect(
      (await shared('PB test: USD tickets', '100.00', { currency: 'USD' })).errors,
    ).toBeUndefined();

    const after = (await spending(noa)).mySpending;
    expect(after.personal).toBe(plus(before.personal, 12.5));
    expect(after.groupShare).toBe(plus(before.groupShare, 20 + 46));
    expect(after.total).toBe(plus(before.total, 12.5 + 20 + 46));
  });

  it('has no personal budget until one is set, and clears it again', async () => {
    expect((await spending(noa)).mySpending.budget).toBeNull();

    const set = await gql(noa, SET, { t: tripId, b: '5000' });
    expect(set.errors).toBeUndefined();
    const { mySpending } = await spending(noa);
    expect(mySpending.budget).toMatchObject({ total: '5000.00' });
    // The seeded flight is left out of the budget, so less than the total counts against it.
    expect(Number(mySpending.budget!.spent)).toBeLessThan(Number(mySpending.total));
    expect(mySpending.budget!.remaining).toBe((5000 - Number(mySpending.budget!.spent)).toFixed(2));

    expect((await gql(noa, SET, { t: tripId, b: null })).errors).toBeUndefined();
    expect((await spending(noa)).mySpending.budget).toBeNull();
  });

  it("takes today's spending off today's share", async () => {
    await gql(noa, SET, { t: tripId, b: '5000' });
    const before = (await spending(noa)).mySpending.budget!;
    await gql(noa, ADD, {
      i: {
        tripId,
        description: 'PB test: coffee today',
        amount: '10.00',
        personal: true,
        spentAt: new Date().toISOString(),
      },
    });
    const after = (await spending(noa)).mySpending.budget!;
    expect(after.perDay).toBe(before.perDay);
    expect(after.leftToday).toBe(plus(before.leftToday as string, -10));
    expect(after.spent).toBe(plus(before.spent as string, 10));
  });

  it('skips expenses left out of the budget, but keeps them in my share', async () => {
    await gql(noa, SET, { t: tripId, b: '5000' });
    const before = (await spending(noa)).mySpending;
    expect(
      (await shared('PB test: flight', '80.00', { excludeFromBudget: true })).errors,
    ).toBeUndefined();
    const after = (await spending(noa)).mySpending;
    expect(after.groupShare).toBe(plus(before.groupShare, 40));
    expect(after.budget).toEqual(before.budget);
  });

  it("keeps one member's budget invisible to and unaffected by the others", async () => {
    await gql(maya, SET, { t: tripId, b: null });
    const mayaBefore = await spending(maya);
    const groupBefore = mayaBefore.expenseSummary;

    await gql(noa, SET, { t: tripId, b: '1234.50' });
    const mayaAfter = await spending(maya);
    expect(mayaAfter).toEqual(mayaBefore);
    expect(mayaAfter.mySpending.budget).toBeNull();
    expect((await spending(noa)).expenseSummary).toEqual(groupBefore);

    await gql(maya, SET, { t: tripId, b: '900' });
    expect((await spending(noa)).mySpending.budget).toMatchObject({ total: '1234.50' });
    expect((await spending(maya)).mySpending.budget).toMatchObject({ total: '900.00' });
  });

  it('lets a viewer set their own budget, but not a stranger, and checks the amount', async () => {
    expect((await gql(daniel, SET, { t: tripId, b: '300' })).errors).toBeUndefined();
    expect((await spending(daniel)).mySpending.budget).toMatchObject({ total: '300.00' });

    const bad = await gql(noa, SET, { t: tripId, b: '-5' });
    expect(bad.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    const nonsense = await gql(noa, SET, { t: tripId, b: 'lots' });
    expect(nonsense.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');

    const outsider = await gql(stranger, SET, { t: tripId, b: '100' });
    expect(outsider.errors?.[0]?.extensions?.code).toMatch(/FORBIDDEN|NOT_FOUND/);
  });
});
