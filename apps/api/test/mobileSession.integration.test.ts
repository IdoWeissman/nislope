/**
 * The mobile app's sign-in: a session token sent as `Authorization: Bearer` instead of a cookie,
 * over HTTP (GraphQL and REST) and WebSocket. Run with:
 *   pnpm db:seed && pnpm --filter @ogdan/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createClient } from 'graphql-ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { hashPassword } from '../src/auth/passwords.js';

const run = process.env.INTEGRATION === '1';
const EMAIL = 'mobile-session-test@example.com';
const PASSWORD = 'phone-password-1';
const NEW_EMAIL = 'mobile-account-test@example.com';

describe.runIf(run)('Mobile sessions', () => {
  let db: Db;
  let server: App;
  let port = 0;

  const post = (query: string, variables: Record<string, unknown> = {}, token?: string) => {
    const req = request(server.app).post('/graphql');
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send({ query, variables });
  };
  const SIGN_IN =
    'mutation($i: SignInInput!) { createMobileSession(input: $i) { token user { email } } }';
  const ME = '{ me { email } }';
  const signIn = async () =>
    (await post(SIGN_IN, { i: { email: EMAIL, password: PASSWORD } })).body.data.createMobileSession
      .token as string;

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    await db.user.deleteMany({ where: { email: { in: [EMAIL, NEW_EMAIL] } } });
    await db.user.create({
      data: { email: EMAIL, name: 'Phone', passwordHash: await hashPassword(PASSWORD) },
    });
    server = await createApp(env, db, undefined, { mailer: null });
    await new Promise<void>((r) => server.httpServer.listen(0, r));
    port = (server.httpServer.address() as { port: number }).port;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { in: [EMAIL, NEW_EMAIL] } } });
    await server.stop();
    await db.$disconnect();
  });

  it('signs in without a cookie and returns a token', async () => {
    const res = await post(SIGN_IN, { i: { email: EMAIL.toUpperCase(), password: PASSWORD } });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.body.data.createMobileSession.user).toEqual({ email: EMAIL });
    expect(res.body.data.createMobileSession.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);

    const wrong = await post(SIGN_IN, { i: { email: EMAIL, password: 'nope-nope-nope' } });
    expect(wrong.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
  });

  it('creates an account from the phone and returns a token, not a cookie', async () => {
    const CREATE =
      'mutation($i: SignUpInput!) { createMobileAccount(input: $i) { token user { email name } } }';
    const input = { email: ` ${NEW_EMAIL.toUpperCase()} `, name: ' Noam ', password: 'new-pw-123' };
    const res = await post(CREATE, { i: input });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.body.data.createMobileAccount.user).toEqual({ email: NEW_EMAIL, name: 'Noam' });
    const token = res.body.data.createMobileAccount.token as string;
    expect((await post(ME, {}, token)).body.data.me).toEqual({ email: NEW_EMAIL });

    const again = await post(CREATE, { i: input });
    expect(again.body.errors[0].extensions.code).toBe('ACCOUNT_EXISTS');
    const short = await post(CREATE, {
      i: { ...input, email: 'mobile-short-pw@example.com', password: 'short' },
    });
    expect(short.body.errors[0].message).toBe('Password must be at least 8 characters');
  });

  it('authenticates GraphQL and REST requests with the bearer token', async () => {
    const token = await signIn();
    expect((await post(ME, {}, token)).body.data.me).toEqual({ email: EMAIL });
    expect((await post(ME)).body.data.me).toBeNull();
    expect((await post(ME, {}, 'not-a-token')).body.data.me).toBeNull();
    // An assistant token is not a session, even when it looks like one.
    for (const prefix of ['ogdan_pat_', 'tw_pat_'])
      expect((await post(ME, {}, `${prefix}${'a'.repeat(43)}`)).body.data.me).toBeNull();
    // REST routes (uploads, assistant) take the same token: a member check, not 401.
    const rest = await request(server.app)
      .get('/api/trips/00000000-0000-4000-8000-000000000000/assistant')
      .set('Authorization', `Bearer ${token}`);
    expect(rest.status).toBe(404);
  });

  it('authenticates live updates over WebSocket with the token in connectionParams', async () => {
    const token = await signIn();
    const client = createClient({
      url: `ws://127.0.0.1:${port}/graphql`,
      webSocketImpl: WebSocket,
      connectionParams: { authorization: `Bearer ${token}` },
    });
    const me = await new Promise<unknown>((resolve, reject) => {
      let result: unknown;
      client.subscribe(
        { query: ME },
        { next: (v) => (result = v), error: reject, complete: () => resolve(result) },
      );
    });
    await client.dispose();
    expect(me).toEqual({ data: { me: { email: EMAIL } } });
  });

  it('a password change signs every phone out', async () => {
    const token = await signIn();
    await new Promise((r) => setTimeout(r, 5));
    await db.user.update({ where: { email: EMAIL }, data: { passwordChangedAt: new Date() } });
    expect((await post(ME, {}, token)).body.data.me).toBeNull();
  });
});
