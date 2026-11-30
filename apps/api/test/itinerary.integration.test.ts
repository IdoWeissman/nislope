/**
 * The itinerary agrees with itself: the agenda, a day's bookings, a plan's booking and the day
 * planner all place bookings the same way (docs/adr/0002). Builds its own trip, so it doesn't
 * depend on the seed's dates. Run with:  pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Itinerary', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let days: { id: string; date: string }[] = [];
  const ids: Record<string, string> = {};

  const gql = async (query: string, variables: Record<string, unknown> = {}) => {
    const res = (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: unknown[];
    };
    expect(res.errors).toBeUndefined();
    return res.data;
  };
  const book = async (key: string, input: Record<string, unknown>) => {
    const data = await gql(
      'mutation($t: ID!, $i: BookingInput!) { createBooking(tripId: $t, input: $i) { id } }',
      {
        t: tripId,
        i: input,
      },
    );
    ids[key] = data.createBooking.id;
  };
  const plan = async (key: string, day: number, title: string, startTime: string) => {
    const data = await gql(
      'mutation($i: ProposeActivityInput!) { proposeActivity(input: $i) { id } }',
      {
        i: { tripId, title, dayId: days[day]!.id, startTime, scheduleNow: true },
      },
    );
    ids[key] = data.proposeActivity.id;
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test', GOOGLE_PLACES_API_KEY: '' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
    owner = request.agent(server.app);
    await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    const trip = await gql(
      'mutation($i: CreateTripInput!) { createTrip(input: $i) { id days { id date } } }',
      {
        i: {
          name: 'Itinerary agreement trip',
          destination: 'Lisbon',
          startDate: '2027-06-01',
          endDate: '2027-06-03',
          timeZone: 'Europe/Lisbon',
        },
      },
    );
    tripId = trip.createTrip.id;
    days = trip.createTrip.days;

    await book('dinner', {
      type: 'DINING',
      title: 'Taberna da Rua',
      startLocal: '2027-06-01T19:30',
    });
    // 00:30 in Madrid on the 2nd is 23:30 in Lisbon on the 1st: it belongs to the 2nd.
    await book('show', {
      type: 'EVENT',
      title: 'Late show',
      startLocal: '2027-06-02T00:30',
      endLocal: '2027-06-02T02:00',
      timeZone: 'Europe/Madrid',
    });
    await book('flight', {
      type: 'FLIGHT',
      title: 'TAP home',
      segments: [
        {
          number: 'TP 1',
          fromCode: 'LIS',
          toCode: 'TLV',
          departLocal: '2027-06-03T09:00',
          arriveLocal: '2027-06-03T16:00',
          departTz: 'Europe/Lisbon',
          arriveTz: 'Asia/Jerusalem',
        },
      ],
    });
    await plan('dinnerPlan', 0, 'Dinner at Taberna da Rua', '19:30');
    await plan('nightWalk', 1, 'Night walk', '01:00');
  });

  afterAll(async () => {
    if (tripId) await db.trip.delete({ where: { id: tripId } });
    await server.stop();
    await db.$disconnect();
  });

  it('places every booking on the same day for the agenda, the day and the planner', async () => {
    const trip = (
      await gql(
        `query($t: ID!) { trip(id: $t) { days { id bookings { id }
          activities { id booking { id } }
          plan { freeUntil issues { kind activityId } } } } }`,
        { t: tripId },
      )
    ).trip;
    const agendas = await Promise.all(
      days.map(
        async (d) =>
          (
            await gql(
              'query($t: ID!, $d: ID!) { trip(id: $t) { agenda(dayId: $d) { kind time booking { id } activity { id } } } }',
              {
                t: tripId,
                d: d.id,
              },
            )
          ).trip.agenda as {
            kind: string;
            time: string;
            booking: { id: string } | null;
            activity: { id: string } | null;
          }[],
      ),
    );

    // Agenda rows, in the one order.
    expect(agendas.map((a) => a.map((i) => `${i.time} ${i.kind}`))).toEqual([
      ['19:30 BOOKING'],
      ['00:30 BOOKING', '01:00 ACTIVITY'],
      ['09:00 BOOKING'],
    ]);

    // A day's bookings are the agenda's booking rows.
    trip.days.forEach((d: { bookings: { id: string }[] }, i: number) => {
      const fromAgenda = agendas[i]!.flatMap((r) =>
        r.kind === 'BOOKING' && r.booking ? [r.booking.id] : [],
      );
      expect(d.bookings.map((b) => b.id)).toEqual(fromAgenda);
    });

    // The dinner plan rides on the dinner booking, and says so itself.
    expect(agendas[0]![0]).toMatchObject({
      booking: { id: ids.dinner },
      activity: { id: ids.dinnerPlan },
    });
    const dinnerPlan = trip.days[0].activities.find((a: { id: string }) => a.id === ids.dinnerPlan);
    expect(dinnerPlan.booking).toEqual({ id: ids.dinner });

    // The planner sees the late show on the 2nd (it clashes with the walk there), not on the 1st.
    expect(trip.days[0].plan.issues).toEqual([]);
    expect(trip.days[1].plan.issues).toContainEqual({
      kind: 'BOOKING_CLASH',
      activityId: ids.nightWalk,
    });
    // And the flight on the 3rd, leaving 2 h 30 min before take-off.
    expect(trip.days[2].plan.freeUntil).toBe('06:30');
  });
});
