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
          endDate: '2027-06-04',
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

    // A train with three legs on the 4th: each leg blocks its own time, the last runs past midnight.
    const trainLeg = (n: string, depart: string, arrive: string) => ({
      number: n,
      fromName: 'A',
      toName: 'B',
      departLocal: depart,
      arriveLocal: arrive,
      departTz: 'Europe/Lisbon',
      arriveTz: 'Europe/Lisbon',
    });
    await book('train', {
      type: 'TRANSPORT',
      title: 'CP trains',
      segments: [
        trainLeg('IC 1', '2027-06-04T10:00', '2027-06-04T11:00'),
        trainLeg('IC 2', '2027-06-04T15:00', '2027-06-04T16:30'),
        trainLeg('IC 3', '2027-06-04T22:00', '2027-06-05T00:30'),
      ],
    });
    await plan('coffee', 3, 'Coffee', '12:00');
    await plan('museum', 3, 'Museum', '15:30');
    await plan('nightCap', 3, 'Night cap', '22:30');
  });

  it('blocks each leg of a multi-leg train on its own, past midnight too', async () => {
    const day = (
      await gql(
        `query($t: ID!) { trip(id: $t) { days {
          bookingEntries { kind time booking { id } segment { number } plan { id } }
          plan { issues { kind activityId } } } } }`,
        { t: tripId },
      )
    ).trip.days[3];
    // One entry per leg, at the leg's own time; the plans around them stand for nothing booked.
    expect(day.bookingEntries).toEqual(
      [
        ['10:00', 'IC 1'],
        ['15:00', 'IC 2'],
        ['22:00', 'IC 3'],
      ].map(([time, number]) => ({
        kind: 'BOOKING',
        time,
        booking: { id: ids.train },
        segment: { number },
        plan: null,
      })),
    );
    const clashes = day.plan.issues
      .filter((i: { kind: string }) => i.kind === 'BOOKING_CLASH')
      .map((i: { activityId: string }) => i.activityId);
    expect(clashes.sort()).toEqual([ids.museum, ids.nightCap].sort());
  });

  afterAll(async () => {
    if (tripId) await db.trip.delete({ where: { id: tripId } });
    await server.stop();
    await db.$disconnect();
  });

  it('places every booking on the same day for the agenda, the day and the planner', async () => {
    const trip = (
      await gql(
        `query($t: ID!) { trip(id: $t) { days { id bookingEntries { kind booking { id } plan { id } }
          activities { id booking { id } }
          plan { freeUntil issues { kind activityId } } } } }`,
        { t: tripId },
      )
    ).trip;
    const agendas = await Promise.all(
      days.slice(0, 3).map(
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

    // A day's booking entries are the agenda's booking rows, with the same plan on them.
    type DayEntry = { kind: string; booking: { id: string }; plan: { id: string } | null };
    trip.days.slice(0, 3).forEach((d: { bookingEntries: DayEntry[] }, i: number) => {
      const fromAgenda = agendas[i]!.flatMap((r) =>
        r.kind === 'BOOKING' && r.booking ? [`${r.booking.id} ${r.activity?.id ?? '-'}`] : [],
      );
      expect(d.bookingEntries.map((e) => `${e.booking.id} ${e.plan?.id ?? '-'}`)).toEqual(
        fromAgenda,
      );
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

  it('changes a plan, keeps what is left out, and clears what is null', async () => {
    const PLAN = 'id title description link location startTime durationMinutes costPerPerson';
    const update = async (i: Record<string, unknown>) =>
      (
        await gql(`mutation($i: UpdateActivityInput!) { updateActivity(input: $i) { ${PLAN} } }`, {
          i,
        })
      ).updateActivity;
    await plan('edited', 3, 'Old title', '10:00');
    const activityId = ids.edited;
    const full = await update({
      activityId,
      title: '  Museum ',
      description: 'Bring ID',
      link: 'museum.example.com/tickets',
      durationMinutes: 90,
      costPerPerson: '12.50',
    });
    expect(full).toMatchObject({
      title: 'Museum',
      description: 'Bring ID',
      link: 'https://museum.example.com/tickets',
      startTime: '10:00',
      durationMinutes: 90,
      costPerPerson: '12.50',
    });
    const cleared = await update({ activityId, link: null, startTime: null, dayId: days[0]!.id });
    expect(cleared).toMatchObject({
      title: 'Museum',
      description: 'Bring ID',
      link: null,
      startTime: null,
    });
    const { trip } = await gql('query($t: ID!) { trip(id: $t) { days { activities { id } } } }', {
      t: tripId,
    });
    const on = trip.days.map((d: { activities: { id: string }[] }) =>
      d.activities.some((a) => a.id === activityId),
    );
    expect(on).toEqual([true, false, false, false]);

    for (const [i, he] of [
      [{ link: 'javascript:alert(1)' }, /קישור/],
      [{ title: ' ' }, /כותרת/],
      [{ durationMinutes: 2 }, /[א-ת]/],
      [{ costPerPerson: '1.234' }, /עלות/],
    ] as const) {
      const res = await owner
        .post('/graphql')
        .set('Accept-Language', 'he')
        .send({
          query: 'mutation($i: UpdateActivityInput!) { updateActivity(input: $i) { id } }',
          variables: { i: { activityId, ...i } },
        });
      expect(res.body.errors?.[0]?.message).toMatch(he);
    }
  });

  it('gives a plan a part of the day in place of a time', async () => {
    const send = async (i: Record<string, unknown>) =>
      (
        await owner
          .post('/graphql')
          .set('Accept-Language', 'he')
          .send({
            query:
              'mutation($i: UpdateActivityInput!) { updateActivity(input: $i) { startTime partOfDay } }',
            variables: { i: { activityId: ids.parted, ...i } },
          })
      ).body;
    await plan('parted', 3, 'Stroll', '10:00');
    const at = async (i: Record<string, unknown>) => (await send(i)).data.updateActivity;
    const evening = { startTime: null, partOfDay: 'EVENING' };
    expect(await at({ partOfDay: 'EVENING' })).toEqual(evening);
    // An app from before parts of the day saves "no time" with every edit: the part stays.
    expect(await at({ title: 'Evening stroll', startTime: null })).toEqual(evening);
    expect(await at({ startTime: '19:00' })).toEqual({ startTime: '19:00', partOfDay: null });
    expect(await at({ startTime: null, partOfDay: 'MORNING' })).toEqual({
      startTime: null,
      partOfDay: 'MORNING',
    });
    const both = await send({ startTime: '09:00', partOfDay: 'EVENING' });
    expect(both.errors[0].message).toBe('בוחרים שעה או חלק מהיום, לא את שניהם.');
    expect(await at({ startTime: null, partOfDay: null })).toEqual({
      startTime: null,
      partOfDay: null,
    });
    await gql('mutation($id: ID!) { removeActivity(activityId: $id) }', { id: ids.parted });
  });

  it('removes a plan everywhere and brings it back where it was', async () => {
    await plan('gone', 3, 'Changed our minds', '11:00');
    const state = async () => {
      const { trip } = await gql(
        'query($t: ID!, $d: ID!) { trip(id: $t) { proposalCounts { scheduled } days { activities { id } } agenda(dayId: $d) { activity { id } } } }',
        { t: tripId, d: days[3]!.id },
      );
      return {
        counts: trip.proposalCounts,
        board: trip.days[3].activities.some((a: { id: string }) => a.id === ids.gone),
        agenda: trip.agenda.some((a: any) => a.activity?.id === ids.gone),
      };
    };
    const before = await state();
    expect(before).toMatchObject({ board: true, agenda: true });
    await gql('mutation($id: ID!) { removeActivity(activityId: $id) }', { id: ids.gone });
    const after = await state();
    expect(after).toMatchObject({ board: false, agenda: false });
    expect(after.counts.scheduled).toBe(before.counts.scheduled - 1);
    // A removed plan can't be changed or moved, only brought back.
    const res = await owner.post('/graphql').send({
      query: 'mutation($i: UpdateActivityInput!) { updateActivity(input: $i) { id } }',
      variables: { i: { activityId: ids.gone, title: 'Back?' } },
    });
    expect(res.body.errors?.[0]?.message).toBe('Only plans on the itinerary can be changed.');
    const listed = await gql(
      'query($id: ID!) { trip(id: $id) { proposals(status: REMOVED) { id } } }',
      { id: tripId },
    );
    expect(listed.trip.proposals).toEqual([]);
    const restore = () =>
      owner.post('/graphql').send({
        query: 'mutation($id: ID!) { restoreActivity(activityId: $id) { id } }',
        variables: { id: ids.gone },
      });
    const removedAt = (hoursAgo: number) =>
      db.activity.update({
        where: { id: ids.gone },
        data: { removedAt: new Date(Date.now() - hoursAgo * 3_600_000) },
      });
    await removedAt(25);
    expect((await restore()).body.errors?.[0]?.message).toBe(
      'That plan can no longer be brought back.',
    );
    await removedAt(23);
    await gql('mutation($id: ID!) { restoreActivity(activityId: $id) { id } }', { id: ids.gone });
    expect(await state()).toEqual(before);
  });

  it('lets each member, viewers included, say in or out for themselves', async () => {
    const as = async (email: string, role: 'EDITOR' | 'VIEWER') => {
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      await db.tripMember.create({ data: { tripId, userId: user.id, role } });
      const agent = request.agent(server.app);
      await agent.post('/graphql').send({
        query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
        variables: { i: { email, password: 'nislope-demo' } },
      });
      return { agent, id: user.id };
    };
    const maya = await as('maya@nislope.app', 'EDITOR');
    const daniel = await as('daniel@nislope.app', 'VIEWER');
    const answer = async (who: typeof owner, activityId: string, joining: boolean | null) =>
      (
        await who.post('/graphql').send({
          query: `mutation($a: ID!, $j: Boolean) { setJoining(activityId: $a, joining: $j) {
            viewerJoining joining { name } notJoining { name } } }`,
          variables: { a: activityId, j: joining },
        })
      ).body;
    const names = (list: { name: string }[]) => list.map((u) => u.name);

    await plan('hike', 2, 'Morning hike', '08:00');
    const hike = ids.hike!;
    expect((await answer(owner, hike, true)).data.setJoining.viewerJoining).toBe(true);
    await answer(maya.agent, hike, true);
    const third = (await answer(daniel.agent, hike, false)).data.setJoining;
    expect(third.viewerJoining).toBe(false);
    expect(names(third.joining)).toEqual(['Ido', 'Maya']);
    expect(names(third.notJoining)).toEqual(['Daniel']);
    // Changing an answer replaces it; null takes it back.
    expect(names((await answer(maya.agent, hike, false)).data.setJoining.joining)).toEqual(['Ido']);
    const cleared = (await answer(owner, hike, null)).data.setJoining;
    expect(cleared).toMatchObject({ viewerJoining: null, joining: [] });

    // Voters start as in once their idea makes it onto the itinerary, and only then.
    await db.trip.update({ where: { id: tripId }, data: { voteThreshold: 2 } });
    const idea = (
      await gql('mutation($i: ProposeActivityInput!) { proposeActivity(input: $i) { id } }', {
        i: { tripId, title: 'Boat trip', dayId: days[2]!.id },
      })
    ).proposeActivity.id;
    expect((await answer(owner, idea, true)).errors[0].message).toBe(
      'Only plans on the itinerary can be joined.',
    );
    const vote = (who: typeof owner) =>
      who.post('/graphql').send({
        query:
          'mutation($a: ID!) { toggleVote(activityId: $a) { status viewerJoining joining { name } } }',
        variables: { a: idea },
      });
    expect((await vote(owner)).body.data.toggleVote.joining).toEqual([]);
    const won = (await vote(maya.agent)).body.data.toggleVote;
    expect(won).toMatchObject({ status: 'SCHEDULED', viewerJoining: true });
    expect(names(won.joining)).toEqual(['Ido', 'Maya']);

    // Outsiders can't answer, and leaving the trip takes the answers along.
    await gql('mutation($t: ID!, $u: ID!) { removeMember(tripId: $t, userId: $u) }', {
      t: tripId,
      u: maya.id,
    });
    expect((await answer(maya.agent, hike, true)).errors).toHaveLength(1);
    expect(await db.attendance.count({ where: { userId: maya.id, activity: { tripId } } })).toBe(0);
  });
});
