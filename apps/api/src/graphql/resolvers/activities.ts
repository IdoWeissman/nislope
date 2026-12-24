import { GraphQLError } from 'graphql';
import { placeForInput } from './places.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import { badInput, requireTripRole } from '../errors.js';
import type { Context } from '../context.js';
import type { PartOfDay } from '../../generated/prisma/client.js';
import { publishTripEvent, pubsub, tripTopic } from '../pubsub.js';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** A removed plan can come back for a day. */
const undoLimit = () => new Date(Date.now() - 86_400_000);

/** A length in minutes, the same limits as setActivityTiming. */
function minutes(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (value < 5) throw badInput('At least 5 minutes.');
  if (value > 16 * 60) throw badInput('At most 16 hours.');
  return value;
}

/** A web address people can open: "museum.pt/tickets" gets https://, anything but http(s) is refused. */
function webLink(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const bad = () => badInput('Links must be a web address, like https://example.com.');
  if (text.length > 2000 || /\s/.test(text)) throw bad();
  // "example.com:8080" is a host and port, not a scheme
  const url = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(url)) throw bad();
  const { protocol, hostname, username, href } = new URL(url);
  // "dana@mail.com" parses as a user name on mail.com
  if (!/^https?:$/.test(protocol) || username || !/^[^.]+(\.[^.]+)+\.?$/.test(hostname))
    throw bad();
  return href;
}

/** Last on its day (or in Unplanned). Counting would tie with a plan after one was removed. */
async function nextPosition(
  db: Pick<Context['db'], 'activity'>,
  tripId: string,
  dayId: string | null,
): Promise<number> {
  const { _max } = await db.activity.aggregate({
    where: { tripId, dayId, status: 'SCHEDULED' },
    _max: { position: true },
  });
  return (_max.position ?? -1) + 1;
}

/** A plan has an exact time or a part of the day: setting one clears the other. */
function planTime(input: { startTime?: string | null; partOfDay?: PartOfDay | null }): {
  startTime?: string | null;
  partOfDay?: PartOfDay | null;
} {
  const { startTime, partOfDay } = input;
  if (startTime && !TIME_RE.test(startTime)) throw badInput('Use HH:mm for time.');
  if (startTime && partOfDay) throw badInput('Choose a time or a part of the day, not both.');
  if (startTime) return { startTime, partOfDay: null };
  if (partOfDay) return { startTime: null, partOfDay };
  // An app from before parts of the day sends only `startTime: null`: the part stays.
  return { startTime: startTime === undefined ? undefined : null, partOfDay };
}

const notFound = () =>
  new GraphQLError('Activity not found', { extensions: { code: 'NOT_FOUND' } });

export const activityResolvers: Resolvers = {
  Mutation: {
    proposeActivity: async (_p, { input }, ctx) => {
      await requireTripRole(ctx, input.tripId, 'EDITOR');
      if (!input.title.trim()) throw badInput('Title is required.');
      const time = planTime(input);
      if (input.costPerPerson && !MONEY_RE.test(input.costPerPerson)) {
        throw badInput('Cost must be a number with up to 2 decimals.');
      }
      if (input.dayId) {
        const day = await ctx.db.day.findUnique({ where: { id: input.dayId } });
        if (!day || day.tripId !== input.tripId)
          throw badInput('That day is not part of this trip.');
      }

      const place = input.googlePlaceId ? await placeForInput(ctx, input.googlePlaceId) : null;

      const schedule = input.scheduleNow === true;
      const position = schedule ? await nextPosition(ctx.db, input.tripId, input.dayId ?? null) : 0;

      const activity = await ctx.db.activity.create({
        data: {
          tripId: input.tripId,
          createdById: ctx.viewerId!,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          location: input.location?.trim() || null,
          dayId: input.dayId ?? null,
          ...time,
          costPerPerson: input.costPerPerson || null,
          placeId: place?.id ?? null,
          durationMinutes: minutes(input.durationMinutes),
          link: webLink(input.link),
          status: schedule ? 'SCHEDULED' : 'PROPOSED',
          position,
        },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, schedule ? 'ACTIVITY_UPDATED' : 'ACTIVITY_PROPOSED', {
        activityId: activity.id,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    setActivityPlace: async (_p, { activityId, googlePlaceId }, ctx) => {
      const activity = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!activity || activity.status === 'REMOVED')
        throw badInput('That activity no longer exists.');
      await requireTripRole(ctx, activity.tripId, 'EDITOR');
      const place = googlePlaceId ? await placeForInput(ctx, googlePlaceId) : null;
      const updated = await ctx.db.activity.update({
        where: { id: activityId },
        data: { placeId: place?.id ?? null },
      });
      ctx.loaders.itineraryByTrip.clear(updated.tripId);
      await publishTripEvent(updated.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return updated;
    },

    updateActivity: async (_p, { input }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: input.activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status !== 'SCHEDULED')
        throw badInput('Only plans on the itinerary can be changed.');
      const { title, costPerPerson, dayId } = input;
      if (title !== undefined && !title?.trim()) throw badInput('Title is required.');
      const time = planTime(input);
      if (costPerPerson && !MONEY_RE.test(costPerPerson))
        throw badInput('Cost must be a number with up to 2 decimals.');
      if (dayId) {
        const day = await ctx.db.day.findUnique({ where: { id: dayId } });
        if (!day || day.tripId !== target.tripId)
          throw badInput('That day is not part of this trip.');
      }
      const link = input.link === undefined ? undefined : webLink(input.link);
      const durationMinutes =
        input.durationMinutes === undefined ? undefined : minutes(input.durationMinutes);
      const place = input.googlePlaceId ? await placeForInput(ctx, input.googlePlaceId) : null;
      const text = (v: string | null | undefined) =>
        v === undefined ? undefined : v?.trim() || null;
      const moved = dayId !== undefined && dayId !== target.dayId;

      const activity = await ctx.db.activity.update({
        where: { id: target.id },
        data: {
          title: title?.trim(),
          description: text(input.description),
          location: text(input.location),
          link,
          durationMinutes,
          ...time,
          costPerPerson: costPerPerson === undefined ? undefined : costPerPerson || null,
          placeId: input.googlePlaceId === undefined ? undefined : (place?.id ?? null),
          ...(moved && {
            dayId,
            // last on its new day, like a new plan (its time still decides where it shows)
            position: await nextPosition(ctx.db, target.tripId, dayId),
          }),
        },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, moved ? 'ACTIVITY_MOVED' : 'ACTIVITY_UPDATED', {
        activityId: activity.id,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    removeActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status === 'REMOVED') return true; // someone else got there first
      if (target.status !== 'SCHEDULED')
        throw badInput('Only plans on the itinerary can be changed.');
      await ctx.db.$transaction([
        ctx.db.activity.update({
          where: { id: activityId },
          data: { status: 'REMOVED', removedAt: new Date() },
        }),
        // Removed plans past their Undo time go for good, on every trip.
        ctx.db.activity.deleteMany({
          where: { status: 'REMOVED', removedAt: { lt: undoLimit() } },
        }),
      ]);
      ctx.loaders.itineraryByTrip.clear(target.tripId);
      await publishTripEvent(target.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return true;
    },

    restoreActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw badInput('That plan can no longer be brought back.');
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status === 'SCHEDULED') return target; // already back
      if (target.status !== 'REMOVED' || !target.removedAt || target.removedAt < undoLimit())
        throw badInput('That plan can no longer be brought back.');
      const activity = await ctx.db.activity.update({
        where: { id: activityId },
        data: { status: 'SCHEDULED', removedAt: null },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    toggleVote: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({
        where: { id: activityId },
        include: { trip: { select: { voteThreshold: true } } },
      });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status !== 'PROPOSED') throw badInput('Voting is closed for this activity.');
      const userId = ctx.viewerId!;

      const activity = await ctx.db.$transaction(async (tx) => {
        const key = { activityId_userId: { activityId, userId } };
        const existing = await tx.vote.findUnique({ where: key });
        if (existing) await tx.vote.delete({ where: key });
        else await tx.vote.create({ data: { activityId, userId } });

        const votes = await tx.vote.count({ where: { activityId } });
        if (votes >= target.trip.voteThreshold) {
          const position = await nextPosition(tx, target.tripId, target.dayId);
          // Voting for it said "I want to do this": the voters start as joining.
          const voters = await tx.vote.findMany({
            where: { activityId },
            orderBy: { createdAt: 'asc' },
          });
          await tx.attendance.createMany({
            data: voters.map((v) => ({
              activityId,
              userId: v.userId,
              joining: true,
              answeredAt: v.createdAt,
            })),
            skipDuplicates: true,
          });
          return tx.activity.update({
            where: { id: activityId },
            data: { status: 'SCHEDULED', position },
          });
        }
        return tx.activity.findUniqueOrThrow({ where: { id: activityId } });
      });

      ctx.loaders.voteCountByActivity.clear(activityId);
      ctx.loaders.viewerVoted.clear(activityId);
      ctx.loaders.attendanceByActivity.clear(activityId);
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'VOTE_CHANGED', { activityId, actorId: userId });
      return activity;
    },

    setJoining: async (_p, { activityId, joining }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      // Only about oneself, so viewers can answer too.
      await requireTripRole(ctx, target.tripId);
      if (target.status !== 'SCHEDULED')
        throw badInput('Only plans on the itinerary can be joined.');
      const userId = ctx.viewerId!;
      if (joining == null) await ctx.db.attendance.deleteMany({ where: { activityId, userId } });
      else
        await ctx.db.attendance.upsert({
          where: { activityId_userId: { activityId, userId } },
          create: { activityId, userId, joining },
          update: { joining, answeredAt: new Date() },
        });
      ctx.loaders.attendanceByActivity.clear(activityId);
      await publishTripEvent(target.tripId, 'ACTIVITY_UPDATED', { activityId, actorId: userId });
      return target;
    },

    declineActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'OWNER');
      if (target.status !== 'PROPOSED') throw badInput('Only open proposals can be declined.');
      const activity = await ctx.db.activity.update({
        where: { id: activityId },
        data: { status: 'DECLINED' },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    moveActivity: async (_p, { input }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: input.activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status !== 'SCHEDULED') throw badInput('Only scheduled activities can be moved.');
      const toDayId = input.dayId ?? null;
      if (toDayId) {
        const day = await ctx.db.day.findUnique({ where: { id: toDayId } });
        if (!day || day.tripId !== target.tripId)
          throw badInput('That day is not part of this trip.');
      }

      const activity = await ctx.db.$transaction(async (tx) => {
        const siblings = await tx.activity.findMany({
          where: {
            tripId: target.tripId,
            dayId: toDayId,
            status: 'SCHEDULED',
            NOT: { id: target.id },
          },
          orderBy: [{ position: 'asc' }, { startTime: 'asc' }],
          select: { id: true },
        });
        const index = Math.max(0, Math.min(input.position, siblings.length));
        const ordered = [...siblings.map((s) => s.id)];
        ordered.splice(index, 0, target.id);
        for (const [position, id] of ordered.entries()) {
          await tx.activity.update({
            where: { id },
            data: id === target.id ? { position, dayId: toDayId } : { position },
          });
        }

        // Close the gap in the day it came from.
        if (target.dayId !== toDayId) {
          const source = await tx.activity.findMany({
            where: { tripId: target.tripId, dayId: target.dayId, status: 'SCHEDULED' },
            orderBy: { position: 'asc' },
            select: { id: true },
          });
          for (const [position, { id }] of source.entries()) {
            await tx.activity.update({ where: { id }, data: { position } });
          }
        }
        return tx.activity.findUniqueOrThrow({ where: { id: target.id } });
      });

      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_MOVED', {
        activityId: activity.id,
        actorId: ctx.viewerId,
      });
      return activity;
    },
  },

  Subscription: {
    tripEvents: {
      subscribe: async (_p, { tripId }, ctx) => {
        await requireTripRole(ctx, tripId);
        return pubsub.asyncIterableIterator(tripTopic(tripId));
      },
    },
  },

  Activity: {
    costPerPerson: (a) => a.costPerPerson?.toFixed(2) ?? null,
    createdBy: async (a, _args, ctx) => {
      const user = await ctx.loaders.userById.load(a.createdById);
      if (!user) throw new Error(`User ${a.createdById} not found`);
      return user;
    },
    voteCount: (a, _args, ctx) => ctx.loaders.voteCountByActivity.load(a.id),
    viewerHasVoted: (a, _args, ctx) => ctx.loaders.viewerVoted.load(a.id),
    voters: (a, _args, ctx) => ctx.loaders.votersByActivity.load(a.id),
    joining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).flatMap((r) => (r.joining ? r.user : [])),
    notJoining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).flatMap((r) => (r.joining ? [] : r.user)),
    viewerJoining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).find((r) => r.user.id === ctx.viewerId)
        ?.joining ?? null,
    booking: async (a, _args, ctx) => {
      if (a.status !== 'SCHEDULED' || !a.dayId) return null;
      return (await ctx.loaders.itineraryByTrip.load(a.tripId))?.bookingOf(a.id) ?? null;
    },
  },
};
