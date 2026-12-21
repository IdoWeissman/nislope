import { randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { aiConfig, parseText } from '../../bookings/parse/index.js';
import {
  CarRentalInputError,
  cleanCarRental,
  DB_NULL,
  nextDetails,
  readCarRental,
  type CarRentalStored,
} from '../../bookings/carRental.js';
import { computeReminders, DEFAULT_PREFS, upcoming } from '../../bookings/reminders.js';
import {
  BookingInputError,
  missingFields,
  timedParts,
  toBookingData,
} from '../../bookings/service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Entry } from '../../itinerary/index.js';
import { instantToLocal, localTime } from '../../lib/time.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, forbidden, requireTripRole } from '../errors.js';
import type { AgendaItemModel, BookingEntryModel, BookingModel } from '../models.js';
import { publishTripEvent } from '../pubsub.js';

const notFound = (what: string) =>
  new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });

async function tripZone(ctx: Context, tripId: string) {
  return (await ctx.loaders.tripById.load(tripId))?.timeZone ?? 'UTC';
}
const zoneOf = async (ctx: Context, b: BookingModel) =>
  b.timeZone ?? (await tripZone(ctx, b.tripId));

const END_LABEL = {
  CHECK_IN: 'Check in',
  CHECK_OUT: 'Check out',
  PICK_UP: 'Pick up',
  DROP_OFF: 'Return',
} as const;

/** An itinerary entry as the agenda shows it: a plan paired with a booking rides on its row. */
function agendaItem(e: Entry): AgendaItemModel {
  if (e.kind === 'PLAN')
    return {
      kind: 'ACTIVITY',
      time: e.time,
      title: e.plan.title,
      subtitle: e.plan.location,
      booking: null,
      activity: e.plan,
    };
  const b = e.booking;
  const base = { kind: e.kind, time: e.time, booking: b, activity: e.plan };
  if (e.kind !== 'BOOKING')
    return {
      ...base,
      title: `${END_LABEL[e.kind]} · ${b.title}`,
      subtitle: b.address ?? b.location,
    };
  const s = e.segment;
  if (s) {
    const route = [s.fromCode ?? s.fromName, s.toCode ?? s.toName].filter(Boolean).join(' → ');
    const arrive = s.arrivesAt
      ? ` · arrives ${localTime(s.arrivesAt, s.arriveTz ?? e.zone)} local`
      : '';
    return {
      ...base,
      title: `${b.type === 'FLIGHT' ? 'Flight' : 'Train'} ${route}`.trim(),
      subtitle: `${s.number ?? b.provider ?? ''}${arrive}`.trim() || null,
    };
  }
  return {
    ...base,
    title: b.title,
    subtitle:
      [b.location, b.confirmationCode && `ref. ${b.confirmationCode}`]
        .filter(Boolean)
        .join(' · ') || null,
  };
}

async function loadBooking(ctx: Context, id: string) {
  const b = await ctx.db.booking.findUnique({
    where: { id },
    include: { segments: { orderBy: { position: 'asc' } } },
  });
  if (!b) throw notFound('Booking');
  return b;
}

function wrapInput<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof BookingInputError || err instanceof CarRentalInputError)
      throw badInput(err.message);
    throw err;
  }
}

/**
 * The car details to save (undefined: leave them as they are). Drivers must be on the trip;
 * someone who isn't can't be listed, so a booking can't name strangers.
 */
async function carRentalToSave(
  ctx: Context,
  tripId: string,
  input: { type: string; carRental?: Parameters<typeof cleanCarRental>[0] | null },
): Promise<CarRentalStored | undefined> {
  if (input.type !== 'CAR_RENTAL' || input.carRental === undefined) return undefined;
  const car = wrapInput(() => cleanCarRental(input.carRental ?? {}));
  if (car.driverIds.length) {
    const members = await ctx.loaders.memberIdsByTrip.load(tripId);
    if (car.driverIds.some((id) => !members.has(id)))
      throw badInput('Drivers must be members of this trip.');
  }
  return car;
}

const toDbDetails = (d: ReturnType<typeof nextDetails>) =>
  d === DB_NULL ? Prisma.DbNull : (d as Prisma.InputJsonValue | undefined);

async function myPrefs(ctx: Context, tripId: string) {
  const row = await ctx.db.reminderPreference.findUnique({
    where: { tripId_userId: { tripId, userId: ctx.viewerId! } },
  });
  return row ?? { tripId, userId: ctx.viewerId!, ...DEFAULT_PREFS };
}

export const bookingResolvers: Resolvers = {
  Trip: {
    timeZone: (t) => t.timeZone,
    bookings: (t, _a, ctx) => ctx.loaders.bookingsByTrip.load(t.id),
    booking: async (t, { id }, ctx) =>
      (await ctx.loaders.bookingsByTrip.load(t.id)).find((b) => b.id === id) ?? null,
    bookingStats: async (t, _a, ctx) => {
      const all = (await ctx.loaders.bookingsByTrip.load(t.id)).filter(
        (b) => b.status !== 'CANCELLED',
      );
      return {
        total: all.length,
        needsDetails: all.filter((b) => b.status === 'NEEDS_DETAILS').length,
      };
    },
    upNext: async (t, _a, ctx) => {
      const now = Date.now();
      let best: {
        booking: BookingModel;
        segment: BookingModel['segments'] extends (infer S)[] | undefined ? S | null : null;
        startsAt: Date;
      } | null = null;
      for (const b of await ctx.loaders.bookingsByTrip.load(t.id)) {
        for (const p of timedParts(b)) {
          if (p.at.getTime() > now && (!best || p.at < best.startsAt))
            best = { booking: b, segment: p.segment, startsAt: p.at };
        }
      }
      return best;
    },
    agenda: async (t, { dayId }, ctx) => {
      const day = (await ctx.loaders.itineraryByTrip.load(t.id))?.day(dayId);
      if (!day) throw notFound('Day');
      return day.entries.map(agendaItem);
    },
    reminders: async (t, { limit }, ctx) => {
      await requireTripRole(ctx, t.id);
      const list = computeReminders(
        await ctx.loaders.bookingsByTrip.load(t.id),
        await myPrefs(ctx, t.id),
        t.timeZone,
        ctx.locale,
      );
      return upcoming(list).slice(0, Math.max(1, Math.min(limit ?? 5, 50)));
    },
    myReminderPreferences: async (t, _a, ctx) => {
      await requireTripRole(ctx, t.id);
      return myPrefs(ctx, t.id);
    },
    attachments: (t, { limit }, ctx) =>
      ctx.db.attachment.findMany({
        where: { tripId: t.id },
        orderBy: { createdAt: 'desc' },
        take: Math.max(1, Math.min(limit ?? 20, 100)),
      }),
    calendarUrl: async (t, _a, ctx) => {
      await requireTripRole(ctx, t.id);
      let token = t.calendarToken;
      if (!token) {
        token = randomBytes(18).toString('base64url');
        await ctx.db.trip.update({ where: { id: t.id }, data: { calendarToken: token } });
      }
      return `${ctx.env.PUBLIC_API_URL}/cal/${token}.ics`;
    },
  },

  Day: {
    /** The day's booking entries, as the itinerary places them (plans on their own are left out). */
    bookingEntries: async (day, _a, ctx) => {
      const entries = (await ctx.loaders.itineraryByTrip.load(day.tripId))?.day(day.id)?.entries;
      return (entries ?? []).filter((e): e is BookingEntryModel => e.kind !== 'PLAN');
    },
    stay: async (day, _a, ctx) =>
      (await ctx.loaders.itineraryByTrip.load(day.tripId))?.day(day.id)?.stay ?? null,
    carRental: async (day, _a, ctx) =>
      (await ctx.loaders.itineraryByTrip.load(day.tripId))?.day(day.id)?.carRental ?? null,
  },

  Booking: {
    price: (b) => b.price?.toFixed(2) ?? null,
    segments: async (b, _a, ctx) =>
      b.segments ??
      ctx.db.bookingSegment.findMany({ where: { bookingId: b.id }, orderBy: { position: 'asc' } }),
    attachments: (b, _a, ctx) => ctx.loaders.attachmentsByBooking.load(b.id),
    startLocal: async (b, _a, ctx) =>
      b.startsAt ? instantToLocal(b.startsAt, await zoneOf(ctx, b)) : null,
    endLocal: async (b, _a, ctx) =>
      b.endsAt ? instantToLocal(b.endsAt, await zoneOf(ctx, b)) : null,
    missingFields: (b) => missingFields(b),
    carRental: (b) => {
      if (b.type !== 'CAR_RENTAL') return null;
      const car = readCarRental(b.details);
      return car ? { ...car, tripId: b.tripId } : null;
    },
    createdBy: async (b, _a, ctx) => {
      const u = await ctx.loaders.userById.load(b.createdById);
      if (!u) throw notFound('User');
      return u;
    },
    moveTargets: async (b, _a, ctx) => {
      const viewerId = ctx.viewerId;
      if (!viewerId) return [];
      const here = await ctx.db.tripMember.findUnique({
        where: { tripId_userId: { tripId: b.tripId, userId: viewerId } },
      });
      if (!here || here.role === 'VIEWER') return [];
      const rows = await ctx.db.tripMember.findMany({
        where: { userId: viewerId, role: { in: ['EDITOR', 'OWNER'] }, tripId: { not: b.tripId } },
        include: { trip: true },
      });
      const day = b.startsAt ? instantToLocal(b.startsAt, await zoneOf(ctx, b)).slice(0, 10) : null;
      return rows
        .map((r) => ({
          trip: r.trip,
          containsBooking:
            !!day &&
            r.trip.startDate.toISOString().slice(0, 10) <= day &&
            day <= r.trip.endDate.toISOString().slice(0, 10),
        }))
        .sort(
          (x, y) =>
            Number(y.containsBooking) - Number(x.containsBooking) ||
            x.trip.startDate.getTime() - y.trip.startDate.getTime(),
        );
    },
  },

  BookingSegment: {
    departLocal: (s) => instantToLocal(s.departsAt, s.departTz ?? 'UTC'),
    arriveLocal: (s) =>
      s.arrivesAt ? instantToLocal(s.arrivesAt, s.arriveTz ?? s.departTz ?? 'UTC') : null,
  },

  Attachment: {
    url: (a, _x, ctx) => ctx.storage.signedUrl(a.storageKey, a.fileName, a.mimeType),
    uploadedBy: async (a, _x, ctx) => {
      const u = await ctx.loaders.userById.load(a.uploadedById);
      if (!u) throw notFound('User');
      return u;
    },
    booking: (a, _x, ctx) =>
      a.bookingId
        ? ctx.db.booking.findUnique({
            where: { id: a.bookingId },
            include: { segments: { orderBy: { position: 'asc' } } },
          })
        : null,
  },

  CarRentalDetails: {
    // Only people still on the trip, in the order they were listed.
    drivers: async (c, _a, ctx) => {
      if (!c.driverIds.length) return [];
      const members = await ctx.loaders.memberIdsByTrip.load(c.tripId);
      const users = await Promise.all(
        c.driverIds.filter((id) => members.has(id)).map((id) => ctx.loaders.userById.load(id)),
      );
      return users.filter((u) => u !== null);
    },
  },

  BookingDraft: {
    toCheck: (d) => d.toCheck ?? [],
    segments: (d) => d.segments,
  },

  Mutation: {
    createBooking: async (_p, { tripId, input, source, attachmentIds }, ctx) => {
      await requireTripRole(ctx, tripId, 'EDITOR');
      // Times without an explicit zone are in the trip's zone.
      const tz = await tripZone(ctx, tripId);
      const final = wrapInput(() => toBookingData(input, tz));
      const car = await carRentalToSave(ctx, tripId, input);
      const details = toDbDetails(nextDetails(null, input.type, car));
      const ids = [...new Set(attachmentIds ?? [])];
      if (ids.length) {
        const owned = await ctx.db.attachment.count({ where: { id: { in: ids }, tripId } });
        if (owned !== ids.length) throw badInput('Attachments must belong to this trip.');
      }
      const booking = await ctx.db.$transaction(async (tx) => {
        const created = await tx.booking.create({
          data: {
            ...final.data,
            ...(details !== undefined && { details }),
            tripId,
            createdById: ctx.viewerId!,
            source: source ?? 'MANUAL',
            segments: { create: final.segments },
          },
          include: { segments: { orderBy: { position: 'asc' } } },
        });
        if (ids.length)
          await tx.attachment.updateMany({
            where: { id: { in: ids } },
            data: { bookingId: created.id },
          });
        return created;
      });
      ctx.loaders.bookingsByTrip.clear(tripId);
      ctx.loaders.itineraryByTrip.clear(tripId);
      await publishTripEvent(tripId, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      return booking;
    },

    updateBooking: async (_p, { id, input }, ctx) => {
      const existing = await loadBooking(ctx, id);
      await requireTripRole(ctx, existing.tripId, 'EDITOR');
      const fallback = existing.timeZone ?? (await tripZone(ctx, existing.tripId));
      const { data, segments } = wrapInput(() => toBookingData(input, fallback));
      const car = await carRentalToSave(ctx, existing.tripId, input);
      const details = toDbDetails(nextDetails(existing.details, input.type, car));
      const booking = await ctx.db.$transaction(async (tx) => {
        await tx.bookingSegment.deleteMany({ where: { bookingId: id } });
        return tx.booking.update({
          where: { id },
          data: {
            ...data,
            ...(details !== undefined && { details }),
            segments: { create: segments },
          },
          include: { segments: { orderBy: { position: 'asc' } } },
        });
      });
      ctx.loaders.bookingsByTrip.clear(existing.tripId);
      ctx.loaders.itineraryByTrip.clear(existing.tripId);
      await publishTripEvent(existing.tripId, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      return booking;
    },

    deleteBooking: async (_p, { id }, ctx) => {
      const existing = await loadBooking(ctx, id);
      const role = await requireTripRole(ctx, existing.tripId, 'EDITOR');
      if (role !== 'OWNER' && existing.createdById !== ctx.viewerId)
        throw forbidden('Only the person who added it or the owner can delete this booking.');
      // Its documents go with it: remove the rows and the stored files (not just unlink them).
      const files = await ctx.db.attachment.findMany({
        where: { bookingId: id },
        select: { storageKey: true },
      });
      await ctx.db.$transaction([
        ctx.db.attachment.deleteMany({ where: { bookingId: id } }),
        ctx.db.booking.delete({ where: { id } }),
      ]);
      await Promise.all(
        files.map((f) =>
          ctx.storage
            .delete(f.storageKey)
            .catch((err) => console.warn('Could not delete stored file', f.storageKey, err)),
        ),
      );
      ctx.loaders.bookingsByTrip.clear(existing.tripId);
      ctx.loaders.itineraryByTrip.clear(existing.tripId);
      await publishTripEvent(existing.tripId, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      return true;
    },

    moveBooking: async (_p, { id, toTripId }, ctx) => {
      const existing = await loadBooking(ctx, id);
      const fromTripId = existing.tripId;
      await requireTripRole(ctx, fromTripId, 'EDITOR');
      await requireTripRole(ctx, toTripId, 'EDITOR');
      if (toTripId === fromTripId) throw badInput('The booking is already on that trip.');
      // Expenses have no link to a booking, so there is nothing of them to move.
      // Times without their own zone were read in the old trip's zone: keep them there.
      const timeZone = existing.timeZone ?? (await tripZone(ctx, fromTripId));
      const booking = await ctx.db.$transaction(async (tx) => {
        await tx.attachment.updateMany({
          where: { bookingId: id },
          data: { tripId: toTripId },
        });
        return tx.booking.update({
          where: { id },
          data: { tripId: toTripId, timeZone },
          include: { segments: { orderBy: { position: 'asc' } } },
        });
      });
      for (const t of [fromTripId, toTripId]) {
        ctx.loaders.bookingsByTrip.clear(t);
        ctx.loaders.itineraryByTrip.clear(t);
        await publishTripEvent(t, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      }
      return booking;
    },

    attachToBooking: async (_p, { attachmentId, bookingId }, ctx) => {
      const a = await ctx.db.attachment.findUnique({ where: { id: attachmentId } });
      if (!a) throw notFound('Document');
      await requireTripRole(ctx, a.tripId, 'EDITOR');
      if (bookingId) {
        const b = await ctx.db.booking.findUnique({ where: { id: bookingId } });
        if (!b || b.tripId !== a.tripId) throw badInput('That booking is not part of this trip.');
      }
      const updated = await ctx.db.attachment.update({
        where: { id: attachmentId },
        data: { bookingId: bookingId ?? null },
      });
      await publishTripEvent(a.tripId, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      return updated;
    },

    deleteAttachment: async (_p, { id }, ctx) => {
      const a = await ctx.db.attachment.findUnique({ where: { id } });
      if (!a) throw notFound('Document');
      const role = await requireTripRole(ctx, a.tripId, 'EDITOR');
      if (role !== 'OWNER' && a.uploadedById !== ctx.viewerId)
        throw forbidden('Only the uploader or the owner can delete this document.');
      await ctx.db.attachment.delete({ where: { id } });
      await ctx.storage
        .delete(a.storageKey)
        .catch((err) => console.warn('Could not delete stored file', a.storageKey, err));
      await publishTripEvent(a.tripId, 'BOOKING_CHANGED', { actorId: ctx.viewerId });
      return true;
    },

    parseBookingText: async (_p, { tripId, text }, ctx) => {
      await requireTripRole(ctx, tripId, 'EDITOR');
      if (text.length > 200_000)
        throw badInput('That text is too long — paste just the confirmation email.');
      return (await parseText(text, { ai: aiConfig(ctx.env) })).map((d) => ({
        ...d,
        source: 'TEXT' as const,
        attachmentId: null,
        sourceName: 'Pasted text',
      }));
    },

    updateReminderPreferences: async (_p, { tripId, input }, ctx) => {
      await requireTripRole(ctx, tripId);
      const patch = Object.fromEntries(
        Object.entries(input).filter(([, v]) => typeof v === 'boolean'),
      );
      return ctx.db.reminderPreference.upsert({
        where: { tripId_userId: { tripId, userId: ctx.viewerId! } },
        create: { tripId, userId: ctx.viewerId!, ...DEFAULT_PREFS, ...patch },
        update: patch,
      });
    },

    resetCalendarLink: async (_p, { tripId }, ctx) => {
      await requireTripRole(ctx, tripId, 'OWNER');
      const token = randomBytes(18).toString('base64url');
      await ctx.db.trip.update({ where: { id: tripId }, data: { calendarToken: token } });
      return `${ctx.env.PUBLIC_API_URL}/cal/${token}.ics`;
    },
  },
};
