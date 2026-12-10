/**
 * Car rental details end to end: saved with the booking, kept when a client leaves them out,
 * dropped when the type changes, and drivers limited to trip members.
 * Needs a migrated + seeded database. Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { createStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

const CAR = `carRental { car gearbox fuelPolicy insurance pickUpInstructions dropOffLocation
  dropOffAddress drivers { id name } }`;

describe.runIf(run)('Car rental details', () => {
  let db: Db;
  let server: App;
  let owner: ReturnType<typeof request.agent>;
  let tripId = '';
  let members: { id: string; name: string }[] = [];
  let bookingId = '';

  const gql = async (query: string, variables: Record<string, unknown> = {}) =>
    (await owner.post('/graphql').send({ query, variables })).body as {
      data?: any;
      errors?: { message: string }[];
    };

  const base = {
    type: 'CAR_RENTAL',
    title: 'Car rental · Lusa Drive Example',
    startLocal: '2026-12-11T09:30',
    endLocal: '2026-12-13T14:30',
    location: 'Lisbon Airport (LIS), Terminal 1',
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, createStorage(env));
    owner = request.agent(server.app);
    await owner.post('/graphql').send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'nislope-demo' } },
    });
    const trip = (await gql('{ trips { id name members { user { id name } } } }')).data.trips.find(
      (t: { name: string }) => t.name === 'Lisbon with the crew',
    );
    tripId = trip.id;
    members = trip.members.map((m: { user: { id: string; name: string } }) => m.user);
  });

  afterAll(async () => {
    if (bookingId) await db.booking.delete({ where: { id: bookingId } }).catch(() => undefined);
    await server.stop();
    await db.$disconnect();
  });

  it('saves the car, its terms and the drivers, main driver first', async () => {
    const [ido, maya] = members;
    const res = await gql(
      `mutation($t: ID!, $i: BookingInput!) { createBooking(tripId: $t, input: $i) { id ${CAR} } }`,
      {
        t: tripId,
        i: {
          ...base,
          carRental: {
            car: 'Renault Clio or similar',
            gearbox: 'MANUAL',
            driverIds: [maya!.id, ido!.id],
            fuelPolicy: 'Full to full',
            insurance: 'CDW included, excess EUR 1,200',
            pickUpInstructions: 'Desks in arrivals, Terminal 1.',
          },
        },
      },
    );
    expect(res.errors).toBeUndefined();
    bookingId = res.data.createBooking.id;
    expect(res.data.createBooking.carRental).toEqual({
      car: 'Renault Clio or similar',
      gearbox: 'MANUAL',
      fuelPolicy: 'Full to full',
      insurance: 'CDW included, excess EUR 1,200',
      pickUpInstructions: 'Desks in arrivals, Terminal 1.',
      dropOffLocation: null,
      dropOffAddress: null,
      drivers: [maya, ido],
    });
  });

  it('keeps the details when an edit leaves them out, and drops them for another type', async () => {
    const update = (input: object) =>
      gql(
        `mutation($id: ID!, $i: BookingInput!) { updateBooking(id: $id, input: $i) { ${CAR} } }`,
        {
          id: bookingId,
          i: input,
        },
      );
    const kept = await update({ ...base, title: 'Car rental · renamed' });
    expect(kept.data.updateBooking.carRental.car).toBe('Renault Clio or similar');
    const moved = await update({ ...base, type: 'TRANSPORT' });
    expect(moved.data.updateBooking.carRental).toBeNull();
    const back = await update(base);
    expect(back.data.updateBooking.carRental).toBeNull();
  });

  it('refuses a driver who is not on the trip', async () => {
    const res = await gql(
      `mutation($id: ID!, $i: BookingInput!) { updateBooking(id: $id, input: $i) { id } }`,
      {
        id: bookingId,
        i: { ...base, carRental: { driverIds: ['00000000-0000-4000-8000-000000000000'] } },
      },
    );
    expect(res.errors?.[0]?.message).toBe('Drivers must be members of this trip.');
  });
});
