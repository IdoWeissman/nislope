/**
 * Moving a booking to another trip. Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { pubsub, tripTopic } from '../src/graphql/pubsub.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Move a booking to another trip', () => {
  let db: Db;
  let server: App;
  const tripIds: string[] = [];
  let from = '';
  let right = '';
  let other = '';
  let viewerOnly = '';
  let bookingId = '';

  const gql = async (agent: ReturnType<typeof request.agent>, query: string, variables = {}) =>
    (await agent.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: any[];
    };
  const signIn = async (email: string) => {
    const agent = request.agent(server.app);
    await gql(agent, 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }', {
      i: { email, password: 'nislope-demo' },
    });
    return agent;
  };
  const mkTrip = async (
    agent: ReturnType<typeof request.agent>,
    name: string,
    startDate: string,
    endDate: string,
  ) => {
    const r = await gql(agent, 'mutation($i: CreateTripInput!) { createTrip(input: $i) { id } }', {
      i: { name, destination: 'Rome', startDate, endDate, timeZone: 'Europe/Rome' },
    });
    expect(r.errors).toBeUndefined();
    tripIds.push(r.data.createTrip.id);
    return r.data.createTrip.id as string;
  };
  const MOVE = 'mutation($id: ID!, $t: ID!) { moveBooking(id: $id, toTripId: $t) { id } }';

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test', GOOGLE_PLACES_API_KEY: '' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    const owner = await signIn('demo@nislope.app');
    const maya = await signIn('maya@nislope.app');
    from = await mkTrip(owner, 'Move: from', '2027-11-21', '2027-11-24');
    right = await mkTrip(owner, 'Move: right dates', '2028-03-08', '2028-03-12');
    other = await mkTrip(owner, 'Move: other dates', '2028-06-01', '2028-06-05');
    viewerOnly = await mkTrip(maya, 'Move: viewer only', '2028-03-08', '2028-03-12');
    const demo = await db.user.findUniqueOrThrow({ where: { email: 'demo@nislope.app' } });
    await db.tripMember.create({ data: { tripId: viewerOnly, userId: demo.id, role: 'VIEWER' } });

    const b = await gql(
      owner,
      'mutation($t: ID!, $i: BookingInput!) { createBooking(tripId: $t, input: $i) { id } }',
      {
        t: from,
        i: {
          type: 'FLIGHT',
          title: 'Rome ⇄ Lisbon',
          segments: [
            {
              number: 'TP 801',
              fromCode: 'FCO',
              toCode: 'LIS',
              departLocal: '2028-03-10T09:00',
              arriveLocal: '2028-03-10T11:30',
              departTz: 'Europe/Rome',
              arriveTz: 'Europe/Lisbon',
            },
          ],
        },
      },
    );
    expect(b.errors).toBeUndefined();
    bookingId = b.data.createBooking.id;
    await db.attachment.create({
      data: {
        tripId: from,
        bookingId,
        uploadedById: demo.id,
        fileName: 'ticket.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1,
        storageKey: `move-test/${bookingId}`,
      },
    });
  });

  afterAll(async () => {
    for (const id of tripIds) await db.trip.delete({ where: { id } }).catch(() => {});
    await server.stop();
    await db.$disconnect();
  });

  it('lists editable trips, those containing the booking day first', async () => {
    const owner = await signIn('demo@nislope.app');
    const res = await gql(
      owner,
      'query($t: ID!, $b: ID!) { trip(id: $t) { booking(id: $b) { moveTargets { containsBooking trip { id } } } } }',
      { t: from, b: bookingId },
    );
    expect(res.errors).toBeUndefined();
    const targets = res.data.trip.booking.moveTargets;
    expect(targets[0]).toEqual({ containsBooking: true, trip: { id: right } });
    const ids = targets.map((x: { trip: { id: string } }) => x.trip.id);
    expect(ids).toContain(other);
    expect(ids).not.toContain(from);
    expect(ids).not.toContain(viewerOnly);
  });

  it('refuses without edit rights on the destination, or on the source', async () => {
    const owner = await signIn('demo@nislope.app');
    const toViewer = await gql(owner, MOVE, { id: bookingId, t: viewerOnly });
    expect(toViewer.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const maya = await signIn('maya@nislope.app');
    const fromStranger = await gql(maya, MOVE, { id: bookingId, t: viewerOnly });
    expect(fromStranger.errors?.[0].extensions.code).toBe('FORBIDDEN');
    expect((await db.booking.findUniqueOrThrow({ where: { id: bookingId } })).tripId).toBe(from);
  });

  it('moves the booking with its legs and attachments and tells both trips', async () => {
    const owner = await signIn('demo@nislope.app');
    const seen: string[] = [];
    const subs = await Promise.all(
      [from, right].map((t) =>
        pubsub.subscribe(tripTopic(t), (p) => {
          seen.push(`${p.tripEvents.tripId}:${p.tripEvents.kind}`);
        }),
      ),
    );
    const before = await db.booking.findUniqueOrThrow({ where: { id: bookingId } });
    const res = await gql(owner, MOVE, { id: bookingId, t: right });
    expect(res.errors).toBeUndefined();
    const after = await db.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { segments: true, attachments: true },
    });
    expect(after.tripId).toBe(right);
    expect(after.segments).toHaveLength(1);
    expect(after.attachments.map((a) => a.tripId)).toEqual([right]);
    expect(after.startsAt).toEqual(before.startsAt);
    expect(seen.sort()).toEqual([`${from}:BOOKING_CHANGED`, `${right}:BOOKING_CHANGED`].sort());
    subs.forEach((s) => pubsub.unsubscribe(s));

    const itinerary = await gql(owner, 'query($t: ID!) { trip(id: $t) { bookings { title } } }', {
      t: right,
    });
    expect(itinerary.data.trip.bookings.map((b: { title: string }) => b.title)).toContain(
      'Rome ⇄ Lisbon',
    );
  });

  it('rejects moving a booking onto the trip it is already on', async () => {
    const owner = await signIn('demo@nislope.app');
    const res = await gql(owner, MOVE, { id: bookingId, t: right });
    expect(res.errors?.[0].extensions.code).toBe('BAD_USER_INPUT');
  });
});
