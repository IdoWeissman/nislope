/**
 * Amounts in the viewer's home currency, end to end against the seeded database (exchange rates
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

describe.runIf(run)('Amounts in the home currency', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let viewerId = '';
  let seeded: string | null = null;

  /** EUR → ILS at 4 (any day); EUR → VND isn't published. */
  const fakeFetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const [base, to] = [url.searchParams.get('base'), url.searchParams.get('symbols')];
    if (base !== 'EUR' || to !== 'ILS') return new Response('{}', { status: 404 });
    const date = url.pathname.split('/').pop();
    return new Response(JSON.stringify({ amount: 1, base, date, rates: { ILS: 4 } }), {
      status: 200,
    });
  }) as typeof fetch;

  const gql = async (query: string, variables: Record<string, unknown> = {}) =>
    (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string }[];
    };
  const SET = `mutation($c: String) { setHomeCurrency(currency: $c) { homeCurrency } }`;
  const TRIP = `query($id: ID!) { trip(id: $id) {
    homeRate { currency rate date }
    expenses { tripAmount homeAmount }
    members { user { id homeCurrency } }
  } }`;

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { fetch: fakeFetch, mailer: null });
    owner = request.agent(server.app);
    const me = await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    viewerId = me.body.data.signIn.user.id;
    seeded = (await db.user.findUniqueOrThrow({ where: { id: viewerId } })).homeCurrency;
    tripId = (await db.trip.findFirstOrThrow({ where: { name: 'Lisbon with the crew' } })).id;
  });

  afterAll(async () => {
    await db.user.update({ where: { id: viewerId }, data: { homeCurrency: seeded } });
    await server.stop();
    await db.$disconnect();
  });

  it('shows nothing extra until a home currency is set', async () => {
    await gql(SET, { c: null });
    const t = (await gql(TRIP, { id: tripId })).data.trip;
    expect(t.homeRate).toBeNull();
    expect(t.expenses.every((e: { homeAmount: string | null }) => e.homeAmount === null)).toBe(
      true,
    );
  });

  it('converts every amount and gives today’s rate once one is set', async () => {
    const set = await gql(SET, { c: ' ils ' });
    expect(set.errors).toBeUndefined();
    expect(set.data.setHomeCurrency.homeCurrency).toBe('ILS');

    const t = (await gql(TRIP, { id: tripId })).data.trip;
    expect(t.homeRate).toMatchObject({ currency: 'ILS', rate: '4' });
    for (const e of t.expenses as { tripAmount: string; homeAmount: string }[]) {
      expect(e.homeAmount).toBe((Number(e.tripAmount) * 4).toFixed(2));
    }
    // Only the viewer sees their own home currency.
    const others = (t.members as { user: { id: string; homeCurrency: string | null } }[]).filter(
      (m) => m.user.id !== viewerId,
    );
    expect(others.every((m) => m.user.homeCurrency === null)).toBe(true);
    expect(t.members.find((m: { user: { id: string } }) => m.user.id === viewerId).user).toEqual({
      id: viewerId,
      homeCurrency: 'ILS',
    });
  });

  it('shows nothing extra for the trip’s own currency or an unpublished one, and rejects bad codes', async () => {
    await gql(SET, { c: 'EUR' });
    expect((await gql(TRIP, { id: tripId })).data.trip.homeRate).toBeNull();
    await gql(SET, { c: 'VND' });
    const vnd = (await gql(TRIP, { id: tripId })).data.trip;
    expect(vnd.homeRate).toBeNull();
    expect(vnd.expenses[0].homeAmount).toBeNull();
    expect((await gql(SET, { c: 'ABC' })).errors?.[0]?.message).toContain('ISO 4217');
  });
});
