/**
 * Personal expenses, end to end with several signed-in members of the seeded demo trip: only the
 * member who logs one ever sees it. Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import type { AddressInfo } from 'node:net';
import { createClient } from 'graphql-ws';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

type Agent = ReturnType<typeof request.agent>;
type Result = { data?: any; errors?: { message: string; extensions?: { code?: string } }[] };

describe.runIf(run)('Personal expenses', () => {
  let db: Db;
  let server: App;
  /** Noa (editor) logs personal expenses; Maya (editor) must never see them. */
  let noa: Agent;
  let maya: Agent;
  let daniel: Agent;
  let owner: Agent;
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

  const signIn = async (email: string) => {
    const agent = request.agent(server.app);
    const res = await gql(
      agent,
      'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      {
        i: { email, password: 'nislope-demo' },
      },
    );
    expect(res.errors).toBeUndefined();
    ids[email] = res.data.signIn.user.id;
    return agent;
  };

  const FIELDS = `id description category amount currency exchangeRate tripAmount homeAmount
    splitMethod spentAt personal paidBy { id } splits { amount percent user { id } } viewerShare
    isSettlement`;
  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { ${FIELDS} } }`;
  const UPDATE = `mutation($i: UpdateExpenseInput!) { updateExpense(input: $i) { ${FIELDS} } }`;
  const DELETE = `mutation($id: ID!) { deleteExpense(id: $id) }`;
  const MINE = `query($t: ID!) { trip(id: $t) { myExpenses { ${FIELDS} } } }`;

  /** Everything about the trip's money that a member can see. */
  const groupView = async (agent: Agent) => {
    const res = await gql(
      agent,
      `query($t: ID!) { trip(id: $t) {
        expenses { ${FIELDS} }
        expenseSummary { total viewerPaid viewerBalance expenseCount
          budget { total spent remaining perDay leftToday } }
        balances { user { id } amount }
        settlements { from { id } to { id } amount }
        setup { hasExpenses }
      } }`,
      { t: tripId },
    );
    expect(res.errors).toBeUndefined();
    return res.data.trip;
  };

  const personal = (
    description: string,
    amount = '12.50',
    extra: Record<string, unknown> = {},
  ) => ({
    tripId,
    description,
    category: 'Other',
    amount,
    personal: true,
    spentAt: '2026-12-10T12:00:00.000Z',
    ...extra,
  });

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { fetch: fakeFetch, mailer: null });
    await new Promise<void>((r) => server.httpServer.listen(0, r));
    owner = await signIn('demo@nislope.app');
    noa = await signIn('noa@nislope.app');
    maya = await signIn('maya@nislope.app');
    daniel = await signIn('daniel@nislope.app');
    const trip = await db.trip.findFirstOrThrow({
      where: {
        name: 'Lisbon with the crew',
        members: { some: { userId: ids['demo@nislope.app'] } },
      },
    });
    tripId = trip.id;
    await db.trip.update({ where: { id: tripId }, data: { budget: '2500.00' } });
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { tripId, description: { startsWith: 'PE test' } } });
    await server.stop();
    await db.$disconnect();
  });

  it("keeps a member's personal expenses out of everything another member sees", async () => {
    const before = await groupView(maya);
    const noaBefore = await groupView(noa);

    const added = await gql(noa, ADD, { i: personal('PE test: souvenir') });
    expect(added.errors).toBeUndefined();
    const expense = added.data.addExpense;
    expect(expense).toMatchObject({
      personal: true,
      amount: '12.50',
      tripAmount: '12.50',
      splitMethod: 'EXACT',
      paidBy: { id: ids['noa@nislope.app'] },
      splits: [{ amount: '12.50', user: { id: ids['noa@nislope.app'] } }],
      viewerShare: '12.50',
    });
    expect(await groupView(maya)).toEqual(before);

    const edited = await gql(noa, UPDATE, {
      i: { id: expense.id, description: 'PE test: bigger souvenir', amount: '40', personal: true },
    });
    expect(edited.errors).toBeUndefined();
    expect(edited.data.updateExpense).toMatchObject({ amount: '40.00', personal: true });
    expect(await groupView(maya)).toEqual(before);
    // Not even its own logger sees it in the group's list or totals.
    expect(await groupView(noa)).toEqual(noaBefore);

    expect((await gql(noa, DELETE, { id: expense.id })).data).toEqual({ deleteExpense: true });
    expect(await groupView(maya)).toEqual(before);
  });

  it("treats another member's personal expense as not found, even for the owner", async () => {
    const added = await gql(noa, ADD, { i: personal('PE test: private coffee', '3.20') });
    const id = added.data.addExpense.id;
    for (const agent of [maya, owner, daniel]) {
      const edit = await gql(agent, UPDATE, {
        i: { id, description: 'PE test: hijack', amount: '1' },
      });
      expect(edit.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
      const del = await gql(agent, DELETE, { id });
      expect(del.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
    }
    const mine = await gql(noa, MINE, { t: tripId });
    expect(mine.data.trip.myExpenses.find((e: { id: string }) => e.id === id)).toMatchObject({
      description: 'PE test: private coffee',
      amount: '3.20',
    });
    for (const agent of [maya, owner]) {
      const theirs = await gql(agent, MINE, { t: tripId });
      expect(theirs.data.trip.myExpenses.map((e: { id: string }) => e.id)).not.toContain(id);
    }
  });

  it('lists my personal expenses and the shared ones I have a share in, newest first', async () => {
    const [noaId, mayaId] = [ids['noa@nislope.app']!, ids['maya@nislope.app']!];
    const shared = (description: string, splits: string[], spentAt: string, extra = {}) =>
      gql(maya, ADD, {
        i: {
          tripId,
          description,
          amount: '30.00',
          paidById: mayaId,
          splitMethod: 'EQUAL',
          splits: splits.map((userId) => ({ userId })),
          spentAt,
          ...extra,
        },
      });
    const inIt = await shared(
      'PE test: shared with Noa',
      [noaId, mayaId],
      '2026-12-12T10:00:00.000Z',
    );
    const notIn = await shared('PE test: Maya alone', [mayaId], '2026-12-12T11:00:00.000Z');
    const paid = await gql(maya, ADD, {
      i: {
        tripId,
        description: 'PE test: payment',
        category: 'Settlement',
        amount: '5.00',
        paidById: mayaId,
        splitMethod: 'EXACT',
        splits: [{ userId: noaId, value: '5.00' }],
        spentAt: '2026-12-12T12:00:00.000Z',
      },
    });
    expect(paid.errors).toBeUndefined();
    const own = await gql(noa, ADD, {
      i: personal('PE test: dollars', '10.00', {
        currency: 'USD',
        spentAt: '2026-12-12T09:00:00.000Z',
      }),
    });
    expect(own.errors).toBeUndefined();

    const res = await gql(noa, MINE, { t: tripId });
    expect(res.errors).toBeUndefined();
    const rows = res.data.trip.myExpenses as {
      id: string;
      spentAt: string;
      viewerShare: string;
      isSettlement: boolean;
      personal: boolean;
    }[];
    const rowIds = rows.map((r) => r.id);
    expect(rowIds).toContain(inIt.data.addExpense.id);
    expect(rowIds).not.toContain(notIn.data.addExpense.id);
    expect(rowIds).not.toContain(paid.data.addExpense.id);
    expect(rows.every((r) => !r.isSettlement && Number(r.viewerShare) > 0)).toBe(true);
    expect(rows.map((r) => r.spentAt)).toEqual(
      rows
        .map((r) => r.spentAt)
        .sort()
        .reverse(),
    );
    expect(rows.find((r) => r.id === inIt.data.addExpense.id)).toMatchObject({
      personal: false,
      viewerShare: '15.00',
    });
    expect(rows.find((r) => r.id === own.data.addExpense.id)).toMatchObject({
      personal: true,
      currency: 'USD',
      amount: '10.00',
      tripAmount: '9.20',
      viewerShare: '10.00',
    });
    // Every seeded expense is split with everyone, so they're all in Noa's Mine tab too.
    const group = await groupView(noa);
    const shares = group.expenses.filter(
      (e: { isSettlement: boolean; viewerShare: string }) =>
        !e.isSettlement && Number(e.viewerShare) > 0,
    );
    expect(rows.filter((r) => !r.personal)).toHaveLength(shares.length);
  });

  it('lets a viewer keep personal expenses but still not add shared ones', async () => {
    const danielId = ids['daniel@nislope.app']!;
    const own = await gql(daniel, ADD, { i: personal('PE test: viewer snack', '4.00') });
    expect(own.errors).toBeUndefined();
    expect(own.data.addExpense).toMatchObject({ personal: true, paidBy: { id: danielId } });
    const edited = await gql(daniel, UPDATE, {
      i: { id: own.data.addExpense.id, description: 'PE test: viewer lunch', amount: '9.00' },
    });
    expect(edited.errors).toBeUndefined();
    expect(edited.data.updateExpense).toMatchObject({ amount: '9.00', personal: true });
    expect((await gql(daniel, DELETE, { id: own.data.addExpense.id })).data).toEqual({
      deleteExpense: true,
    });

    const shared = await gql(daniel, ADD, {
      i: {
        tripId,
        description: 'PE test: viewer shared',
        amount: '9.00',
        paidById: danielId,
        splitMethod: 'EQUAL',
        splits: [{ userId: danielId }],
      },
    });
    expect(shared.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  });

  it('ignores the payer and split given for a personal expense', async () => {
    const res = await gql(noa, ADD, {
      i: personal('PE test: ignores split', '20.00', {
        paidById: ids['maya@nislope.app'],
        splitMethod: 'EQUAL',
        splits: [{ userId: ids['maya@nislope.app'] }, { userId: ids['noa@nislope.app'] }],
      }),
    });
    expect(res.errors).toBeUndefined();
    expect(res.data.addExpense).toMatchObject({
      paidBy: { id: ids['noa@nislope.app'] },
      splits: [{ amount: '20.00', user: { id: ids['noa@nislope.app'] } }],
    });
  });

  it("won't record a settlement as personal, and a shared expense still needs a payer and split", async () => {
    const settlement = await gql(noa, ADD, {
      i: personal('PE test: personal payment', '5.00', { category: 'Settlement' }),
    });
    expect(settlement.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    const noSplit = await gql(noa, ADD, {
      i: { tripId, description: 'PE test: no split', amount: '5.00' },
    });
    expect(noSplit.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  });

  it("doesn't tell the group about personal changes", async () => {
    const login = await request(server.app).post('/graphql').send({
      query:
        'mutation { signIn(input: { email: "maya@nislope.app", password: "nislope-demo" }) { user { id } } }',
    });
    const cookie = String(login.headers['set-cookie']?.[0] ?? '').split(';')[0];
    const { port } = server.httpServer.address() as AddressInfo;
    const client = createClient({
      url: `ws://localhost:${port}/graphql`,
      webSocketImpl: class extends WebSocket {
        constructor(url: string, protocols?: string | string[]) {
          super(url, protocols, { headers: { cookie } });
        }
      },
    });
    const events: string[] = [];
    client.subscribe<{ tripEvents: { kind: string } }>(
      {
        query: 'subscription($t: ID!) { tripEvents(tripId: $t) { kind } }',
        variables: { t: tripId },
      },
      {
        next: (m) => m.data && events.push(m.data.tripEvents.kind),
        error: () => {},
        complete: () => {},
      },
    );
    await new Promise((r) => setTimeout(r, 200));

    const added = await gql(noa, ADD, { i: personal('PE test: quiet', '2.00') });
    const id = added.data.addExpense.id;
    await gql(noa, UPDATE, { i: { id, description: 'PE test: still quiet', amount: '3' } });
    await gql(noa, DELETE, { id });
    await new Promise((r) => setTimeout(r, 300));
    expect(events).toEqual([]);

    // The same subscription does hear a shared change, so the silence above means something.
    const shared = await gql(noa, ADD, {
      i: {
        tripId,
        description: 'PE test: loud',
        amount: '2.00',
        paidById: ids['noa@nislope.app'],
        splitMethod: 'EQUAL',
        splits: [{ userId: ids['noa@nislope.app'] }],
      },
    });
    expect(shared.errors).toBeUndefined();
    await new Promise((r) => setTimeout(r, 300));
    expect(events).toEqual(['EXPENSE_CHANGED']);
    await client.dispose();
  });

  it("won't leave a personal expense out of the budget, on add or edit", async () => {
    const add = await gql(noa, ADD, {
      i: { ...personal('PE test: out of budget', '3.00'), excludeFromBudget: true },
    });
    expect(add.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(add.errors?.[0]?.message).toMatch(/personal expense can't be left out of the budget/);

    const added = await gql(noa, ADD, {
      i: { ...personal('PE test: stays in', '3.00'), excludeFromBudget: false },
    });
    expect(added.errors).toBeUndefined();
    const edit = await gql(noa, UPDATE, {
      i: {
        id: added.data.addExpense.id,
        description: 'PE test: stays in',
        amount: '3.00',
        excludeFromBudget: true,
      },
    });
    expect(edit.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    const stored = await db.expense.findUniqueOrThrow({ where: { id: added.data.addExpense.id } });
    expect(stored.excludeFromBudget).toBe(false);
  });

  it("can't switch an expense between shared and personal yet", async () => {
    const added = await gql(noa, ADD, { i: personal('PE test: no switch', '2.00') });
    const res = await gql(noa, UPDATE, {
      i: {
        id: added.data.addExpense.id,
        description: 'PE test: no switch',
        amount: '2.00',
        personal: false,
        paidById: ids['noa@nislope.app'],
        splitMethod: 'EQUAL',
        splits: [{ userId: ids['noa@nislope.app'] }],
      },
    });
    expect(res.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  });
});
