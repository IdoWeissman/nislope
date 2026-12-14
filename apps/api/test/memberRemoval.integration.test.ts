/**
 * Leaving a trip or being removed from it takes the member's personal expenses on that trip with
 * the membership, and nothing else. Run with:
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
const OWNER = 'member-removal-owner@example.com';
const MEMBER = 'member-removal-member@example.com';
const FRIEND = 'member-removal-friend@example.com';
const PASSWORD = 'member-removal-password-1';

describe.runIf(run)('removeMember and personal expenses', () => {
  let db: Db;
  let server: App;
  const user = { owner: '', member: '', friend: '' };
  let lisbonId = '';
  let portoId = '';
  const expense = {
    memberLisbon1: '',
    memberLisbon2: '',
    memberPorto: '',
    friendLisbon: '',
    ownerLisbon: '',
    sharedLisbon: '',
  };

  const post = (query: string, variables: Record<string, unknown> = {}, token?: string) => {
    const req = request(server.app).post('/graphql');
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send({ query, variables });
  };
  const signIn = async (email: string) =>
    (
      await post('mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }', {
        i: { email, password: PASSWORD },
      })
    ).body.data.createMobileSession.token as string;
  const REMOVE = 'mutation($t: ID!, $u: ID!) { removeMember(tripId: $t, userId: $u) }';
  const exists = async (key: keyof typeof expense) =>
    (await db.expense.findUnique({ where: { id: expense[key] } })) !== null;

  const personal = (tripId: string, userId: string, description: string) =>
    db.expense.create({
      data: {
        tripId,
        description,
        amount: '12.00',
        currency: 'EUR',
        tripAmount: '12.00',
        paidById: userId,
        splitMethod: 'EXACT',
        personal: true,
        splits: { create: [{ userId, amount: '12.00' }] },
      },
    });

  const cleanUp = async () => {
    const users = await db.user.findMany({
      where: { email: { in: [OWNER, MEMBER, FRIEND] } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    await db.trip.deleteMany({ where: { members: { some: { userId: { in: ids } } } } });
    await db.trip.deleteMany({ where: { id: { in: [lisbonId, portoId].filter(Boolean) } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    await cleanUp();
    const passwordHash = await hashPassword(PASSWORD);
    const create = async (email: string, name: string) =>
      (await db.user.create({ data: { email, name, passwordHash } })).id;
    user.owner = await create(OWNER, 'Owner');
    user.member = await create(MEMBER, 'Member');
    user.friend = await create(FRIEND, 'Friend');
    const dates = { startDate: new Date('2027-03-01'), endDate: new Date('2027-03-03') };
    const trip = (name: string) =>
      db.trip.create({
        data: {
          name,
          destination: name,
          ...dates,
          members: {
            create: [
              { userId: user.owner, role: 'OWNER' },
              { userId: user.member, role: 'EDITOR' },
              { userId: user.friend, role: 'EDITOR' },
            ],
          },
        },
      });
    lisbonId = (await trip('Lisbon')).id;
    portoId = (await trip('Porto')).id;

    expense.memberLisbon1 = (await personal(lisbonId, user.member, 'Sunscreen')).id;
    expense.memberLisbon2 = (await personal(lisbonId, user.member, 'Postcards')).id;
    expense.memberPorto = (await personal(portoId, user.member, 'Port tasting')).id;
    expense.friendLisbon = (await personal(lisbonId, user.friend, 'Book')).id;
    expense.ownerLisbon = (await personal(lisbonId, user.owner, 'Hat')).id;
    // A settled shared expense the member paid: it stays with the group.
    expense.sharedLisbon = (
      await db.expense.create({
        data: {
          tripId: lisbonId,
          description: 'Taxi',
          amount: '15.00',
          currency: 'EUR',
          tripAmount: '15.00',
          paidById: user.member,
          splitMethod: 'EXACT',
          splits: { create: [{ userId: user.member, amount: '15.00' }] },
        },
      })
    ).id;
    server = await createApp(env, db, undefined, { mailer: null });
  });

  afterAll(async () => {
    await cleanUp();
    await server.stop();
    await db.$disconnect();
  });

  it('removing a member deletes exactly their personal expenses on that trip', async () => {
    const res = await post(REMOVE, { t: lisbonId, u: user.member }, await signIn(OWNER));
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.removeMember).toBe(true);

    expect(await exists('memberLisbon1')).toBe(false);
    expect(await exists('memberLisbon2')).toBe(false);
    // Their personal expenses on other trips, others' personal ones and shared ones stay.
    expect(await exists('memberPorto')).toBe(true);
    expect(await exists('friendLisbon')).toBe(true);
    expect(await exists('ownerLisbon')).toBe(true);
    expect(await exists('sharedLisbon')).toBe(true);
    expect(await db.expenseSplit.count({ where: { expenseId: expense.memberLisbon1 } })).toBe(0);
  });

  it('leaving a trip deletes your personal expenses on it', async () => {
    const res = await post(REMOVE, { t: portoId, u: user.member }, await signIn(MEMBER));
    expect(res.body.errors).toBeUndefined();

    expect(await exists('memberPorto')).toBe(false);
    expect(await exists('friendLisbon')).toBe(true);
    expect(
      await db.tripMember.findUnique({
        where: { tripId_userId: { tripId: portoId, userId: user.member } },
      }),
    ).toBeNull();
  });

  it('keeps personal expenses when the removal is refused', async () => {
    const friendPorto = await personal(portoId, user.friend, 'Tram ticket');
    // An open balance blocks removal: the friend paid a dinner shared with the owner.
    await db.expense.create({
      data: {
        tripId: portoId,
        description: 'Dinner',
        amount: '20.00',
        currency: 'EUR',
        tripAmount: '20.00',
        paidById: user.friend,
        splitMethod: 'EQUAL',
        splits: {
          create: [
            { userId: user.friend, amount: '10.00' },
            { userId: user.owner, amount: '10.00' },
          ],
        },
      },
    });
    const res = await post(REMOVE, { t: portoId, u: user.friend }, await signIn(OWNER));
    expect(res.body.errors[0].message).toMatch(/Settle up/);
    expect(await db.expense.findUnique({ where: { id: friendPorto.id } })).not.toBeNull();
  });
});
