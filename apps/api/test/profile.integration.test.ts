/**
 * Settings (updateProfile) end to end against the seeded database. Run with:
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

describe.runIf(run)('Settings: updateProfile', () => {
  let db: Db;
  let server: App;
  let person: Agent;
  let demo: Agent;
  let demoId = '';
  let demoCurrency: string | null = null;
  const email = `settings-${Date.now()}@example.com`;

  const gql = async (agent: Agent, query: string, variables: Record<string, unknown> = {}) =>
    (await agent.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string; extensions?: { code?: string } }[];
    };
  const UPDATE = `mutation($i: UpdateProfileInput!) {
    updateProfile(input: $i) { id name homeCurrency language }
  }`;

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    person = request.agent(server.app);
    await gql(person, 'mutation($i: SignUpInput!) { signUp(input: $i) { user { id } } }', {
      i: { email, name: 'Shir', password: 'settings-pass-1' },
    });
    demo = request.agent(server.app);
    const me = await gql(demo, 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }', {
      i: { email: 'demo@nislope.app', password: 'nislope-demo' },
    });
    demoId = me.data.signIn.user.id;
    demoCurrency = (await db.user.findUniqueOrThrow({ where: { id: demoId } })).homeCurrency;
  });

  afterAll(async () => {
    await db.user.update({ where: { id: demoId }, data: { homeCurrency: demoCurrency } });
    await db.user.deleteMany({ where: { email } });
    await server.stop();
    await db.$disconnect();
  });

  it('needs a signed-in person', async () => {
    const res = await gql(request.agent(server.app), UPDATE, { i: { name: 'X' } });
    expect(res.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('saves the name and currency together, trimmed and upper-cased', async () => {
    const res = await gql(person, UPDATE, { i: { name: '  Shir Levi ', homeCurrency: ' usd ' } });
    expect(res.errors).toBeUndefined();
    expect(res.data.updateProfile).toMatchObject({ name: 'Shir Levi', homeCurrency: 'USD' });
  });

  it('keeps fields that are left out, and null clears the currency', async () => {
    const kept = await gql(person, UPDATE, { i: { homeCurrency: 'ILS' } });
    expect(kept.data.updateProfile).toMatchObject({ name: 'Shir Levi', homeCurrency: 'ILS' });
    const cleared = await gql(person, UPDATE, { i: { homeCurrency: null } });
    expect(cleared.data.updateProfile).toMatchObject({ name: 'Shir Levi', homeCurrency: null });
  });

  it('saves the app language, keeps it when left out, and null follows the device again', async () => {
    const he = await gql(person, UPDATE, { i: { language: 'HE' } });
    expect(he.data.updateProfile).toMatchObject({ name: 'Shir Levi', language: 'HE' });
    const kept = await gql(person, UPDATE, { i: { name: 'Shir Levi' } });
    expect(kept.data.updateProfile.language).toBe('HE');
    const me = await gql(person, '{ me { language } }');
    expect(me.data.me.language).toBe('HE');
    const cleared = await gql(person, UPDATE, { i: { language: null } });
    expect(cleared.data.updateProfile.language).toBeNull();
    const bad = await gql(person, UPDATE, { i: { language: 'FR' } });
    expect(bad.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  });

  it('refuses an empty or too long name and an unknown currency, saving nothing', async () => {
    for (const i of [{ name: '   ' }, { name: 'x'.repeat(61) }, { name: null }]) {
      const res = await gql(person, UPDATE, { i });
      expect(res.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    }
    const bad = await gql(person, UPDATE, { i: { name: 'Shir', homeCurrency: 'XYZ' } });
    expect(bad.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    const me = await gql(person, '{ me { name } }');
    expect(me.data.me.name).toBe('Shir Levi');
  });

  it("keeps the shared Demo account's name, but lets it change its currency", async () => {
    const renamed = await gql(demo, UPDATE, { i: { name: 'Someone else' } });
    expect(renamed.errors?.[0]?.message).toBe("The Demo account's name can't be changed.");
    const same = await gql(demo, UPDATE, { i: { name: 'Ido', homeCurrency: 'GBP' } });
    expect(same.errors).toBeUndefined();
    expect(same.data.updateProfile).toMatchObject({ name: 'Ido', homeCurrency: 'GBP' });
  });
});
