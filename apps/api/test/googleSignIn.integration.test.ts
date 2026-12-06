/**
 * Sign in with Google (#56): new accounts, automatic linking by verified email, the web cookie and
 * the phone token, and deleting an account confirmed with Google. Google itself is faked: each
 * test credential names the account it stands for. Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import type { GoogleAccount, GoogleSignIn } from '../src/auth/google.js';
import { hashPassword } from '../src/auth/passwords.js';
import { AUTH_COOKIE } from '../src/auth/tokens.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';

const run = process.env.INTEGRATION === '1';
const NEW = 'google-new@example.com';
const EXISTING = 'google-existing@example.com';
const PASSWORD = 'existing-password-1';

/** Fake Google: credentials are keys into this table; anything else is rejected like Google does. */
const accounts = new Map<string, GoogleAccount>();
const google: GoogleSignIn = {
  clientId: 'test-client.apps.googleusercontent.com',
  verify: async ({ code, idToken }) => {
    const account = accounts.get(code ?? idToken ?? '');
    if (!account) throw new Error('invalid_grant');
    return account;
  },
};
const googleAccount = (key: string, a: Partial<GoogleAccount> & { email: string }) =>
  accounts.set(key, {
    subject: `sub-${key}`,
    emailVerified: true,
    name: null,
    issuedAt: new Date(),
    ...a,
  });

describe.runIf(run)('Sign in with Google', () => {
  let db: Db;
  let server: App;

  const post = (query: string, variables: Record<string, unknown> = {}, cookie?: string) => {
    const req = request(server.app).post('/graphql');
    if (cookie) req.set('Cookie', cookie);
    return req.send({ query, variables });
  };
  const WEB =
    'mutation($i: GoogleCredentialInput!) { signInWithGoogle(input: $i) { user { id email name } link { email linkToken } } }';
  const PHONE =
    'mutation($i: GoogleCredentialInput!) { createMobileSessionWithGoogle(input: $i) { token user { email } link { email } } }';
  const ME = '{ me { email signInMethods } }';
  const sessionCookie = (res: request.Response) =>
    ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith(`${AUTH_COOKIE}=`))
      ?.split(';')[0];

  /** Accounts the tests created; a deleted one is renamed, so it's found by id. */
  const createdIds = new Set<string>();
  const cleanUp = async () => {
    const users = await db.user.findMany({
      where: {
        OR: [
          { email: { in: [NEW, EXISTING] } },
          { identities: { some: { subject: { startsWith: 'sub-' } } } },
          { id: { in: [...createdIds] } },
        ],
      },
    });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    await cleanUp();
    await db.user.create({
      data: { email: EXISTING, name: 'Existing', passwordHash: await hashPassword(PASSWORD) },
    });
    googleAccount('new', { email: NEW, name: 'Noa Google' });
    googleAccount('existing', { email: 'Google-Existing@Example.com' });
    googleAccount('unverified', { email: 'unverified@example.com', emailVerified: false });
    googleAccount('other', { email: 'someone-else@example.com' });
    googleAccount('demo', { email: 'demo@nislope.app' });
    server = await createApp(env, db, undefined, { mailer: null, google });
  });

  afterAll(async () => {
    await cleanUp();
    await server.stop();
    await db.$disconnect();
  });

  it('tells the sign-in screens whether Google is on', async () => {
    const res = await post('{ authConfig { googleClientId } }');
    expect(res.body.data.authConfig.googleClientId).toBe(google.clientId);
  });

  it('creates an account on first use, signs it in with a cookie, and reuses it after', async () => {
    const first = await post(WEB, { i: { code: 'new' } });
    expect(first.body.errors).toBeUndefined();
    createdIds.add(first.body.data.signInWithGoogle.user.id);
    expect(first.body.data.signInWithGoogle.user).toMatchObject({ email: NEW, name: 'Noa Google' });
    const cookie = sessionCookie(first);
    expect(cookie).toBeDefined();
    expect((await post(ME, {}, cookie)).body.data.me).toEqual({
      email: NEW,
      signInMethods: ['GOOGLE'],
    });

    const again = await post(WEB, { i: { code: 'new' } });
    expect(again.body.data.signInWithGoogle.user.id).toBe(first.body.data.signInWithGoogle.user.id);
    expect(await db.user.count({ where: { email: NEW } })).toBe(1);
  });

  it('links an account that has a password only after that password is entered', async () => {
    const SIGN_IN = 'mutation($i: SignInInput!) { signIn(input: $i) { user { email } } }';
    // Google alone isn't enough: anyone could have signed up with this email (review of #56).
    const res = await post(WEB, { i: { code: 'existing' } });
    expect(res.body.errors).toBeUndefined();
    expect(sessionCookie(res)).toBeUndefined();
    const { link, user } = res.body.data.signInWithGoogle;
    expect(user).toBeNull();
    expect(link.email).toBe(EXISTING);
    expect(await db.authIdentity.count({ where: { subject: 'sub-existing' } })).toBe(0);
    // The phone gets the same answer.
    expect(
      (await post(PHONE, { i: { idToken: 'existing' } })).body.data.createMobileSessionWithGoogle,
    ).toMatchObject({ token: null, link: { email: EXISTING } });

    // A wrong password links nothing; a token can't be used for another account or forged.
    const wrong = await post(SIGN_IN, {
      i: { email: EXISTING, password: 'not-the-password', googleLinkToken: link.linkToken },
    });
    expect(wrong.body.errors[0].message).toMatch(/incorrect/);
    const elsewhere = await post(
      'mutation($i: SignInInput!) { signIn(input: $i) { user { email } } }',
      {
        i: { email: 'demo@nislope.app', password: 'nislope-demo', googleLinkToken: link.linkToken },
      },
    );
    expect(elsewhere.body.errors[0].message).toMatch(/Continue with Google again/);
    const forged = await post(SIGN_IN, {
      i: { email: EXISTING, password: PASSWORD, googleLinkToken: `${link.linkToken}x` },
    });
    expect(forged.body.errors[0].message).toMatch(/Continue with Google again/);
    expect(await db.authIdentity.count({ where: { subject: 'sub-existing' } })).toBe(0);

    // The right password links Google; from then on Google alone signs in.
    const ok = await post(SIGN_IN, {
      i: { email: EXISTING, password: PASSWORD, googleLinkToken: link.linkToken },
    });
    expect(ok.body.data.signIn.user.email).toBe(EXISTING);
    expect((await post(ME, {}, sessionCookie(ok))).body.data.me.signInMethods).toEqual([
      'PASSWORD',
      'GOOGLE',
    ]);
    const again = await post(WEB, { i: { code: 'existing' } });
    expect(again.body.data.signInWithGoogle.user.email).toBe(EXISTING);
    expect(sessionCookie(again)).toBeDefined();
  });

  it('gives the phone app a token instead of a cookie', async () => {
    const res = await post(PHONE, { i: { idToken: 'new' } });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.body.data.createMobileSessionWithGoogle.user.email).toBe(NEW);
    const me = await request(server.app)
      .post('/graphql')
      .set('Authorization', `Bearer ${res.body.data.createMobileSessionWithGoogle.token}`)
      .send({ query: ME });
    expect(me.body.data.me.email).toBe(NEW);
  });

  it('refuses unverified emails, rejected credentials and malformed input', async () => {
    const code = async (i: object) => (await post(WEB, { i })).body.errors?.[0]?.extensions.code;
    expect(await code({ code: 'unverified' })).toBe('GOOGLE_EMAIL_UNVERIFIED');
    expect(await code({ code: 'demo' })).toBe('BAD_USER_INPUT');
    expect(await code({ code: 'forged' })).toBe('GOOGLE_SIGN_IN_FAILED');
    expect(await code({})).toBe('BAD_USER_INPUT');
    expect(await code({ code: 'new', idToken: 'new' })).toBe('BAD_USER_INPUT');
    expect(await db.user.count({ where: { email: 'unverified@example.com' } })).toBe(0);
  });

  it('points a Google-only account to Google when a password is tried', async () => {
    const res = await post('mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }', {
      i: { email: NEW, password: 'whatever-it-is' },
    });
    expect(res.body.errors[0].message).toMatch(/signs in with Google/);
  });

  it('deletes a Google-only account confirmed with a fresh sign-in from its own Google account', async () => {
    const cookie = sessionCookie(await post(WEB, { i: { code: 'new' } }));
    const DELETE =
      'mutation($p: String, $g: GoogleCredentialInput) { deleteAccount(password: $p, google: $g) }';
    const err = async (v: Record<string, unknown>) =>
      (await post(DELETE, v, cookie)).body.errors?.[0]?.message;

    expect(await err({})).toMatch(/Continue with Google to confirm/);
    expect(await err({ p: 'anything-at-all' })).toMatch(/not right/);
    expect(await err({ g: { code: 'other' } })).toMatch(/isn’t the one linked/);
    googleAccount('stale', {
      email: NEW,
      subject: 'sub-new',
      issuedAt: new Date(Date.now() - 11 * 60_000),
    });
    expect(await err({ g: { code: 'stale' } })).toMatch(/again to confirm/);

    const ok = await post(DELETE, { g: { code: 'new' } }, cookie);
    expect(ok.body.errors).toBeUndefined();
    expect(ok.body.data.deleteAccount).toBe(true);
    expect(await db.authIdentity.count({ where: { subject: 'sub-new' } })).toBe(0);

    // The same Google account now starts a brand-new account, not the deleted one.
    const fresh = await post(WEB, { i: { code: 'new' } });
    createdIds.add(fresh.body.data.signInWithGoogle.user.id);
    expect(fresh.body.data.signInWithGoogle.user).toMatchObject({ email: NEW, name: 'Noa Google' });
  });
});
