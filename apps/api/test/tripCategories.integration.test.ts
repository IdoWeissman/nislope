/**
 * A trip's own categories, end to end against the seeded database. Run with:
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

describe.runIf(run)('Trip categories', () => {
  let db: Db;
  let server: App;
  const people: Record<string, { agent: ReturnType<typeof request.agent>; id: string }> = {};
  let tripId = '';
  let otherTripId = '';

  const as = async (who: string, query: string, variables: Record<string, unknown> = {}) =>
    (await people[who]!.agent.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string; extensions: { code: string } }[];
    };

  const ADD = `mutation($i: AddTripCategoryInput!) {
    addTripCategory(input: $i) { id name icon color } }`;
  const UPDATE = `mutation($i: UpdateTripCategoryInput!) {
    updateTripCategory(input: $i) { id name icon color } }`;
  const DELETE = `mutation($id: ID!) { deleteTripCategory(id: $id) }`;
  const TRIP = `query($id: ID!) { trip(id: $id) {
    categories { name icon color }
    expenses { description category }
    myExpenses { description category }
    expenseSummary { stats { byCategory { category amount } } } } }`;
  const EXPENSE = `mutation($i: AddExpenseInput!) { addExpense(input: $i) { id category } }`;

  const look = { icon: 'GIFT', color: 'PLUM' };
  const add = (who: string, name: string, extra: Record<string, unknown> = {}) =>
    as(who, ADD, { i: { tripId, name, ...look, ...extra } });
  const trip = async (who: string) => (await as(who, TRIP, { id: tripId })).data.trip;

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    const stamp = Date.now();
    for (const who of ['owner', 'editor', 'viewer', 'outsider']) {
      const agent = request.agent(server.app);
      const { body } = await agent.post('/graphql').send({
        query: 'mutation($i: SignUpInput!) { signUp(input: $i) { user { id } } }',
        variables: {
          i: { name: who, email: `cat-${who}-${stamp}@example.com`, password: 'category-pass-1' },
        },
      });
      people[who] = { agent, id: body.data.signUp.user.id };
    }
    const dates = { startDate: new Date('2027-03-01'), endDate: new Date('2027-03-05') };
    const make = (name: string) =>
      db.trip.create({
        data: {
          name,
          destination: 'Porto',
          ...dates,
          members: {
            create: [
              { userId: people.owner!.id, role: 'OWNER' },
              { userId: people.editor!.id, role: 'EDITOR' },
              { userId: people.viewer!.id, role: 'VIEWER' },
            ],
          },
        },
      });
    tripId = (await make('Categories test')).id;
    otherTripId = (await make('Categories test, other')).id;
  });

  afterAll(async () => {
    await db.trip.deleteMany({ where: { id: { in: [tripId, otherTripId] } } });
    await db.user.deleteMany({ where: { id: { in: Object.values(people).map((p) => p.id) } } });
    await server.stop();
    await db.$disconnect();
  });

  it('lets an editor add one that every member sees, on that trip only', async () => {
    const { data, errors } = await add('editor', '  Gifts   for home ');
    expect(errors).toBeUndefined();
    expect(data.addTripCategory).toMatchObject({ name: 'Gifts for home', ...look });
    for (const who of ['owner', 'viewer']) {
      expect((await trip(who)).categories).toEqual([{ name: 'Gifts for home', ...look }]);
    }
    const other = await as('owner', TRIP, { id: otherTripId });
    expect(other.data.trip.categories).toEqual([]);
  });

  it('refuses viewers and people outside the trip, for every change', async () => {
    const { id } = await db.tripCategory.findFirstOrThrow({ where: { tripId } });
    for (const who of ['viewer', 'outsider']) {
      const tries = [
        await add(who, 'Nope'),
        await as(who, UPDATE, { i: { id, name: 'Nope', ...look } }),
        await as(who, DELETE, { id }),
      ];
      for (const t of tries) expect(t.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
    }
    expect((await trip('owner')).categories).toHaveLength(1);
  });

  it('refuses a name that is empty, too long, usual in either language, or already there', async () => {
    const message = async (name: string) => (await add('owner', name)).errors?.[0]?.message;
    const taken = 'This trip already has a category with that name.';
    expect(await message('  ')).toBe('Give the category a name.');
    expect(await message('x'.repeat(31))).toBe('A category name can be up to 30 characters.');
    for (const name of ['food', 'Settlement', 'אוכל', 'GIFTS for home']) {
      expect(await message(name)).toBe(taken);
    }
  });

  it("carries a new name to every expense in it, others' personal ones included", async () => {
    const spend = (who: string, input: Record<string, unknown>) =>
      as(who, EXPENSE, { i: { tripId, amount: '10.00', category: 'Gifts for home', ...input } });
    await spend('owner', {
      description: 'Shared gift',
      paidById: people.owner!.id,
      splitMethod: 'EQUAL',
      splits: [{ userId: people.owner!.id }],
    });
    await spend('viewer', { description: 'Secret gift', personal: true });

    const { id } = await db.tripCategory.findFirstOrThrow({ where: { tripId } });
    const renamed = await as('editor', UPDATE, {
      i: { id, name: 'Souvenirs', icon: 'SHOPPING', color: 'PINK' },
    });
    expect(renamed.errors).toBeUndefined();

    const group = await trip('editor');
    expect(group.categories).toEqual([{ name: 'Souvenirs', icon: 'SHOPPING', color: 'PINK' }]);
    // The personal expense stays its owner's secret: not in the list, not in the stats.
    expect(group.expenses).toEqual([{ description: 'Shared gift', category: 'Souvenirs' }]);
    expect(group.expenseSummary.stats.byCategory).toEqual([
      { category: 'Souvenirs', amount: '10.00' },
    ]);
    expect((await trip('viewer')).myExpenses).toEqual([
      { description: 'Secret gift', category: 'Souvenirs' },
    ]);
  });

  it('keeps a name when only the look changes, and can change its capitals', async () => {
    const { id } = await db.tripCategory.findFirstOrThrow({ where: { tripId } });
    const same = await as('owner', UPDATE, { i: { id, name: 'SOUVENIRS', ...look } });
    expect(same.errors).toBeUndefined();
    expect((await trip('owner')).expenses[0].category).toBe('SOUVENIRS');
  });

  it('refuses renaming one to another category on the trip, leaving expenses alone', async () => {
    const { data } = await add('owner', 'Diving');
    const clash = await as('owner', UPDATE, {
      i: { id: data.addTripCategory.id, name: 'souvenirs', ...look },
    });
    expect(clash.errors?.[0]?.message).toBe('This trip already has a category with that name.');
    expect((await trip('owner')).expenses[0].category).toBe('SOUVENIRS');
  });

  it('saves an expense under the category’s own spelling, however it was typed', async () => {
    const spend = async (category: string) =>
      (
        await as('owner', EXPENSE, {
          i: { tripId, amount: '1.00', category, description: 'Typed', personal: true },
        })
      ).data.addExpense.category;
    expect(await spend('diving')).toBe('Diving');
    expect(await spend(' food ')).toBe('Food');
    expect(await spend('Laundry')).toBe('Laundry');
  });

  it('leaves no expense behind when two people rename one at the same time', async () => {
    const { id } = await db.tripCategory.findFirstOrThrow({ where: { tripId, nameKey: 'diving' } });
    const rename = (who: string, name: string) => as(who, UPDATE, { i: { id, name, ...look } });
    const both = await Promise.all([rename('owner', 'Scuba'), rename('editor', 'Snorkel')]);
    for (const r of both) expect(r.errors).toBeUndefined();
    const { name } = await db.tripCategory.findUniqueOrThrow({ where: { id } });
    expect((await trip('owner')).myExpenses.map((e: any) => e.category)).toContain(name);
    await rename('owner', 'Diving');
    expect((await trip('owner')).myExpenses.map((e: any) => e.category)).toContain('Diving');
  });

  it("counts shared expenses and the viewer's own personal ones, never another member's", async () => {
    const COUNTS = `query($id: ID!) { trip(id: $id) { categories { name expenseCount personalCount } } }`;
    const count = async (who: string) => {
      const { expenseCount, personalCount } = (
        await as(who, COUNTS, { id: tripId })
      ).data.trip.categories.find((c: { name: string }) => c.name === 'SOUVENIRS');
      return [expenseCount, personalCount];
    };
    expect(await count('viewer')).toEqual([2, 1]); // the shared gift and their own secret one
    expect(await count('editor')).toEqual([1, 0]);
  });

  it('moves its expenses to the category chosen when deleted, and refuses others', async () => {
    const { data } = await add('owner', 'Taxis');
    const { id } = data.addTripCategory;
    await as('owner', EXPENSE, {
      i: { tripId, amount: '3.00', category: 'Taxis', description: 'Ride', personal: true },
    });
    const DELETE_TO = `mutation($id: ID!, $to: String) { deleteTripCategory(id: $id, moveTo: $to) }`;
    for (const to of ['Taxis', 'Settlement', 'No such one']) {
      const refused = await as('owner', DELETE_TO, { id, to });
      expect(refused.errors?.[0]?.message).toBe('Choose another category for its expenses.');
    }
    expect((await as('owner', DELETE_TO, { id, to: 'souvenirs' })).errors).toBeUndefined();
    const mine = (await trip('owner')).myExpenses;
    expect(mine.find((e: any) => e.description === 'Ride').category).toBe('SOUVENIRS');
  });

  it('moves its expenses to Other when deleted', async () => {
    const { id } = await db.tripCategory.findFirstOrThrow({
      where: { tripId, nameKey: 'souvenirs' },
    });
    expect((await as('editor', DELETE, { id })).data.deleteTripCategory).toBe(true);
    const after = await trip('viewer');
    expect(after.categories.map((c: { name: string }) => c.name)).toEqual(['Diving']);
    expect(after.expenses[0].category).toBe('Other');
    expect(after.myExpenses[0].category).toBe('Other');
    expect((await as('editor', DELETE, { id })).errors?.[0]?.extensions.code).toBe('NOT_FOUND');
  });
});
