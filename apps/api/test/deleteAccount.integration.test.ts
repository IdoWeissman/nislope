/**
 * Deleting an account (Google Play's requirement). Run with:
 *   pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { hashPassword } from '../src/auth/passwords.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';

const run = process.env.INTEGRATION === '1';
const LEAVER = 'delete-account-leaver@example.com';
const FRIEND = 'delete-account-friend@example.com';
const PASSWORD = 'leaving-password-1';

describe.runIf(run)('deleteAccount', () => {
  let db: Db;
  let server: App;
  let leaverId = '';
  let friendId = '';
  let sharedId = '';
  let soloId = '';
  let expenseId = '';
  let leaverPersonalId = '';
  let friendPersonalId = '';

  const post = (query: string, variables: Record<string, unknown> = {}, token?: string) => {
    const req = request(server.app).post('/graphql');
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send({ query, variables });
  };
  const SIGN_IN = 'mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }';
  const DELETE = 'mutation($p: String!) { deleteAccount(password: $p) }';
  const signIn = async () =>
    (await post(SIGN_IN, { i: { email: LEAVER, password: PASSWORD } })).body.data
      ?.createMobileSession?.token as string | undefined;

  const cleanUp = async () => {
    const users = await db.user.findMany({
      where: {
        OR: [
          { email: { in: [LEAVER, FRIEND] } },
          { id: { in: [leaverId, friendId].filter(Boolean) } },
        ],
      },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    await db.trip.deleteMany({ where: { members: { some: { userId: { in: ids } } } } });
    if (sharedId) await db.trip.deleteMany({ where: { id: sharedId } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    await cleanUp();
    const hash = await hashPassword(PASSWORD);
    leaverId = (
      await db.user.create({ data: { email: LEAVER, name: 'Leaver', passwordHash: hash } })
    ).id;
    friendId = (
      await db.user.create({ data: { email: FRIEND, name: 'Friend', passwordHash: hash } })
    ).id;
    const dates = { startDate: new Date('2027-03-01'), endDate: new Date('2027-03-03') };
    const shared = await db.trip.create({
      data: {
        name: 'Shared trip',
        destination: 'Porto',
        ...dates,
        members: {
          create: [
            { userId: leaverId, role: 'OWNER', joinedAt: new Date('2026-01-01') },
            { userId: friendId, role: 'EDITOR', joinedAt: new Date('2026-01-02') },
          ],
        },
      },
    });
    sharedId = shared.id;
    soloId = (
      await db.trip.create({
        data: {
          name: 'Solo trip',
          destination: 'Faro',
          ...dates,
          members: { create: { userId: leaverId, role: 'OWNER' } },
        },
      })
    ).id;
    // The leaver paid 20.00 split with the friend: the friend owes 10.00.
    expenseId = (
      await db.expense.create({
        data: {
          tripId: sharedId,
          description: 'Dinner',
          amount: '20.00',
          currency: 'EUR',
          tripAmount: '20.00',
          paidById: leaverId,
          splitMethod: 'EQUAL',
          splits: {
            create: [
              { userId: leaverId, amount: '10.00' },
              { userId: friendId, amount: '10.00' },
            ],
          },
        },
      })
    ).id;
    const personal = (userId: string, description: string) =>
      db.expense.create({
        data: {
          tripId: sharedId,
          description,
          amount: '8.00',
          currency: 'EUR',
          tripAmount: '8.00',
          paidById: userId,
          splitMethod: 'EXACT',
          personal: true,
          splits: { create: [{ userId, amount: '8.00' }] },
        },
      });
    leaverPersonalId = (await personal(leaverId, 'Sunscreen')).id;
    friendPersonalId = (await personal(friendId, 'Postcards')).id;
    server = await createApp(env, db, undefined, { mailer: null });
  });

  afterAll(async () => {
    await cleanUp();
    await server.stop();
    await db.$disconnect();
  });

  it('asks for the right password', async () => {
    const token = await signIn();
    const res = await post(DELETE, { p: 'wrong-password' }, token);
    expect(res.body.errors[0].message).toBe('That password is not right.');
  });

  it('refuses while a balance is open', async () => {
    const token = await signIn();
    const res = await post(DELETE, { p: PASSWORD }, token);
    expect(res.body.errors[0].message).toBe(
      'Settle up in Shared trip before deleting your account.',
    );
  });

  it('erases the account, hands over shared trips and deletes solo ones', async () => {
    // Settled: the friend paid the leaver back.
    await db.expense.create({
      data: {
        tripId: sharedId,
        description: 'Friend paid Leaver',
        category: 'Settlement',
        amount: '10.00',
        currency: 'EUR',
        tripAmount: '10.00',
        paidById: friendId,
        splitMethod: 'EXACT',
        splits: { create: [{ userId: leaverId, amount: '10.00' }] },
      },
    });
    const token = await signIn();
    const res = await post(DELETE, { p: PASSWORD }, token);
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.deleteAccount).toBe(true);

    expect(await db.trip.findUnique({ where: { id: soloId } })).toBeNull();
    const members = await db.tripMember.findMany({ where: { tripId: sharedId } });
    expect(members).toEqual([expect.objectContaining({ userId: friendId, role: 'OWNER' })]);
    const gone = await db.user.findUniqueOrThrow({ where: { id: leaverId } });
    expect(gone.name).toBe('Deleted user');
    expect(gone.email).not.toContain('leaver');
    // The shared expense stays for the group.
    expect(await db.expense.findUnique({ where: { id: expenseId } })).not.toBeNull();
    // Its personal expenses on the shared trip go; the friend's stay.
    expect(await db.expense.findUnique({ where: { id: leaverPersonalId } })).toBeNull();
    expect(await db.expense.findUnique({ where: { id: friendPersonalId } })).not.toBeNull();

    // The old session no longer works, and the old password doesn't sign in.
    expect((await post('{ me { id } }', {}, token)).body.data?.me ?? null).toBeNull();
    expect(await signIn()).toBeUndefined();
  });
});
