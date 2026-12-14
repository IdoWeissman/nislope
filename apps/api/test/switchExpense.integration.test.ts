/**
 * Switching an expense between shared and personal, end to end with several signed-in members of
 * the seeded demo trip: only its payer may switch it, and the rest of the group sees the expense
 * leave or join their balances, totals and Mine tab. Run with:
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

describe.runIf(run)('Switching an expense between shared and personal', () => {
  let db: Db;
  let server: App;
  /** Noa (editor) pays and switches; Maya (editor) shares; Daniel is a viewer; owner is Ido. */
  let noa: Agent;
  let maya: Agent;
  let daniel: Agent;
  let owner: Agent;
  let tripId = '';
  const ids: Record<string, string> = {};

  const gql = async (agent: Agent, query: string, variables: Record<string, unknown> = {}) =>
    (await agent.post('/graphql').send({ query, variables })).body as Result;

  const signIn = async (email: string) => {
    const agent = request.agent(server.app);
    const res = await gql(
      agent,
      'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      { i: { email, password: 'nislope-demo' } },
    );
    expect(res.errors).toBeUndefined();
    ids[email] = res.data.signIn.user.id;
    return agent;
  };

  const FIELDS = `id description amount tripAmount personal excludeFromBudget paidBy { id }
    splitMethod splits { amount user { id } } viewerShare`;
  const ADD = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { ${FIELDS} } }`;
  const UPDATE = `mutation($i: UpdateExpenseInput!) { updateExpense(input: $i) { ${FIELDS} } }`;

  /** What a member sees of the trip's money, in the Group tab and the Mine tab. */
  const view = async (agent: Agent) => {
    const res = await gql(
      agent,
      `query($t: ID!) { trip(id: $t) {
        expenses { id }
        expenseSummary { total viewerPaid viewerBalance expenseCount
          budget { spent remaining leftToday } }
        balances { user { id } amount }
        settlements { from { id } to { id } amount }
        myExpenses { id personal viewerShare }
      } }`,
      { t: tripId },
    );
    expect(res.errors).toBeUndefined();
    return res.data.trip;
  };

  /** Listens to the trip's live events as Maya; `stop()` returns the kinds heard. */
  const listen = async () => {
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
    return {
      stop: async () => {
        await new Promise((r) => setTimeout(r, 300));
        await client.dispose();
        return events;
      },
    };
  };

  const sharedWithMaya = (description: string, amount = '30.00') => ({
    tripId,
    description,
    amount,
    paidById: ids['noa@nislope.app'],
    splitMethod: 'EQUAL',
    splits: [{ userId: ids['noa@nislope.app'] }, { userId: ids['maya@nislope.app'] }],
    spentAt: '2026-12-10T12:00:00.000Z',
  });

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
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
  });

  afterAll(async () => {
    await db.expense.deleteMany({ where: { tripId, description: { startsWith: 'SW test' } } });
    await server.stop();
    await db.$disconnect();
  });

  it("lets the payer make a shared expense personal, taking it out of everyone else's money", async () => {
    const mayaBefore = await view(maya);
    const added = await gql(noa, ADD, { i: sharedWithMaya('SW test: dinner') });
    expect(added.errors).toBeUndefined();
    const id = added.data.addExpense.id;

    const mayaShared = await view(maya);
    expect(mayaShared.expenses.map((e: { id: string }) => e.id)).toContain(id);
    expect(mayaShared.myExpenses).toContainEqual({ id, personal: false, viewerShare: '15.00' });
    expect(Number(mayaShared.expenseSummary.total)).toBeCloseTo(
      Number(mayaBefore.expenseSummary.total) + 30,
    );

    const events = await listen();
    const switched = await gql(noa, UPDATE, {
      i: { id, description: 'SW test: dinner', amount: '30.00', personal: true },
    });
    expect(switched.errors).toBeUndefined();
    expect(switched.data.updateExpense).toMatchObject({
      personal: true,
      paidBy: { id: ids['noa@nislope.app'] },
      splitMethod: 'EXACT',
      splits: [{ amount: '30.00', user: { id: ids['noa@nislope.app'] } }],
      viewerShare: '30.00',
    });
    expect(await events.stop()).toEqual(['EXPENSE_CHANGED']);

    // Maya is back to where she was before the dinner was ever logged.
    expect(await view(maya)).toEqual(mayaBefore);
    const noaMine = (await view(noa)).myExpenses;
    expect(noaMine).toContainEqual({ id, personal: true, viewerShare: '30.00' });
  });

  it('lets the payer share a personal expense, choosing who shares it', async () => {
    const mayaBefore = await view(maya);
    const added = await gql(noa, ADD, {
      i: {
        tripId,
        description: 'SW test: taxi',
        amount: '20.00',
        personal: true,
        spentAt: '2026-12-10T12:00:00.000Z',
      },
    });
    expect(added.errors).toBeUndefined();
    const id = added.data.addExpense.id;
    expect(await view(maya)).toEqual(mayaBefore);

    const events = await listen();
    const { tripId: _t, ...shared } = sharedWithMaya('SW test: taxi', '20.00');
    const switched = await gql(noa, UPDATE, { i: { id, ...shared, personal: false } });
    expect(switched.errors).toBeUndefined();
    expect(switched.data.updateExpense).toMatchObject({
      personal: false,
      splitMethod: 'EQUAL',
      viewerShare: '10.00',
    });
    expect(await events.stop()).toEqual(['EXPENSE_CHANGED']);

    const mayaAfter = await view(maya);
    expect(mayaAfter.expenses.map((e: { id: string }) => e.id)).toContain(id);
    expect(mayaAfter.myExpenses).toContainEqual({ id, personal: false, viewerShare: '10.00' });
    expect(Number(mayaAfter.expenseSummary.total)).toBeCloseTo(
      Number(mayaBefore.expenseSummary.total) + 20,
    );
    expect(Number(mayaAfter.expenseSummary.viewerBalance)).toBeCloseTo(
      Number(mayaBefore.expenseSummary.viewerBalance) - 10,
    );
  });

  it('needs the full payer and split to share a personal expense', async () => {
    const added = await gql(noa, ADD, {
      i: { tripId, description: 'SW test: half', amount: '8.00', personal: true },
    });
    const res = await gql(noa, UPDATE, {
      i: {
        id: added.data.addExpense.id,
        description: 'SW test: half',
        amount: '8.00',
        personal: false,
      },
    });
    expect(res.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  });

  it("won't let anyone but the payer switch a shared expense, the owner included", async () => {
    const added = await gql(noa, ADD, { i: sharedWithMaya('SW test: tickets', '12.00') });
    const id = added.data.addExpense.id;
    for (const agent of [owner, maya]) {
      const res = await gql(agent, UPDATE, {
        i: { id, description: 'SW test: tickets', amount: '12.00', personal: true },
      });
      expect(res.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    }
    // The owner can still edit it as long as it stays shared.
    const kept = await gql(owner, UPDATE, {
      i: { ...sharedWithMaya('SW test: tickets', '14.00'), tripId: undefined, id, personal: false },
    });
    expect(kept.errors).toBeUndefined();
    expect(kept.data.updateExpense).toMatchObject({ personal: false, amount: '14.00' });
  });

  it('needs the editor role to share a personal expense', async () => {
    const danielId = ids['daniel@nislope.app'];
    const added = await gql(daniel, ADD, {
      i: { tripId, description: 'SW test: viewer snack', amount: '4.00', personal: true },
    });
    expect(added.errors).toBeUndefined();
    const res = await gql(daniel, UPDATE, {
      i: {
        id: added.data.addExpense.id,
        description: 'SW test: viewer snack',
        amount: '4.00',
        personal: false,
        paidById: danielId,
        splitMethod: 'EQUAL',
        splits: [{ userId: danielId }],
      },
    });
    expect(res.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    const stored = await db.expense.findUniqueOrThrow({ where: { id: added.data.addExpense.id } });
    expect(stored.personal).toBe(true);
  });

  it("won't let a payer who has become a viewer switch their shared expense", async () => {
    const added = await gql(noa, ADD, { i: sharedWithMaya('SW test: demoted', '16.00') });
    expect(added.errors).toBeUndefined();
    const id = added.data.addExpense.id;
    const member = { tripId_userId: { tripId, userId: ids['noa@nislope.app']! } };
    await db.tripMember.update({ where: member, data: { role: 'VIEWER' } });
    try {
      const res = await gql(noa, UPDATE, {
        i: { id, description: 'SW test: demoted', amount: '16.00', personal: true },
      });
      expect(res.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
      const stored = await db.expense.findUniqueOrThrow({ where: { id } });
      expect(stored.personal).toBe(false);
    } finally {
      await db.tripMember.update({ where: member, data: { role: 'EDITOR' } });
    }
  });

  it('drops "leave out of budget" when a shared expense becomes personal', async () => {
    const added = await gql(noa, ADD, {
      i: { ...sharedWithMaya('SW test: flight', '90.00'), excludeFromBudget: true },
    });
    expect(added.errors).toBeUndefined();
    const res = await gql(noa, UPDATE, {
      i: {
        id: added.data.addExpense.id,
        description: 'SW test: flight',
        amount: '90.00',
        personal: true,
      },
    });
    expect(res.errors).toBeUndefined();
    expect(res.data.updateExpense).toMatchObject({ personal: true, excludeFromBudget: false });
  });

  it("moves a switched expense between the payer's personal total and group share", async () => {
    const SPENDING = `query($t: ID!) { trip(id: $t) {
      mySpending { personal groupShare total budget { spent } } } }`;
    const SET = 'mutation($t: ID!, $b: String) { setMyBudget(tripId: $t, budget: $b) { id } }';
    const spending = async (agent: Agent) => {
      const res = await gql(agent, SPENDING, { t: tripId });
      expect(res.errors).toBeUndefined();
      const m = res.data.trip.mySpending;
      return {
        personal: Number(m.personal),
        groupShare: Number(m.groupShare),
        total: Number(m.total),
        spent: Number(m.budget.spent),
      };
    };
    expect((await gql(noa, SET, { t: tripId, b: '5000.00' })).errors).toBeUndefined();
    expect((await gql(maya, SET, { t: tripId, b: '5000.00' })).errors).toBeUndefined();
    try {
      const added = await gql(noa, ADD, { i: sharedWithMaya('SW test: museum', '40.00') });
      expect(added.errors).toBeUndefined();
      const id = added.data.addExpense.id;
      const noaShared = await spending(noa);
      const mayaShared = await spending(maya);

      const toPersonal = await gql(noa, UPDATE, {
        i: { id, description: 'SW test: museum', amount: '40.00', personal: true },
      });
      expect(toPersonal.errors).toBeUndefined();
      const noaPersonal = await spending(noa);
      expect(noaPersonal.personal).toBeCloseTo(noaShared.personal + 40);
      expect(noaPersonal.groupShare).toBeCloseTo(noaShared.groupShare - 20);
      expect(noaPersonal.total).toBeCloseTo(noaShared.total + 20);
      expect(noaPersonal.spent).toBeCloseTo(noaShared.spent + 20);
      const mayaPersonal = await spending(maya);
      expect(mayaPersonal.personal).toBeCloseTo(mayaShared.personal);
      expect(mayaPersonal.groupShare).toBeCloseTo(mayaShared.groupShare - 20);
      expect(mayaPersonal.spent).toBeCloseTo(mayaShared.spent - 20);

      const { tripId: _t, ...back } = sharedWithMaya('SW test: museum', '40.00');
      const toShared = await gql(noa, UPDATE, { i: { id, ...back, personal: false } });
      expect(toShared.errors).toBeUndefined();
      expect(await spending(noa)).toEqual(noaShared);
      expect(await spending(maya)).toEqual(mayaShared);
    } finally {
      await gql(noa, SET, { t: tripId, b: null });
      await gql(maya, SET, { t: tripId, b: null });
    }
  });
});
