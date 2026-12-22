import DataLoader from 'dataloader';
import type { Db } from '../db.js';
import type {
  Attachment,
  Day,
  ExpenseSplit,
  Place,
  Prisma,
  Trip,
  TripCategory,
  User,
} from '../generated/prisma/client.js';
import { composeItinerary, type Itinerary } from '../itinerary/index.js';
import { convertShares } from '../lib/fx.js';
import { computeBalances, decimalToCents, settleUp, type Transfer } from '../lib/money.js';
import type { BookingModel, ExpenseModel } from './models.js';

export const SETTLEMENT_CATEGORY = 'Settlement';

/**
 * Which of a trip's expenses a read may see — the one place the privacy rule lives. Without a
 * viewer: the group's (shared) expenses only, which is what totals, balances, settle-up, the
 * group budget and every list the group sees are built from. With a viewer (a viewer-scoped view
 * such as the Mine tab): the shared ones plus that viewer's own personal ones.
 */
export function visibleExpenses(
  tripId: string,
  viewerId: string | null = null,
): Prisma.ExpenseWhereInput {
  if (!viewerId) return { tripId, personal: false };
  return { tripId, OR: [{ personal: false }, { personal: true, paidById: viewerId }] };
}

export interface Ledger {
  expenses: ExpenseModel[];
  balances: Map<string, number>;
  settlements: Transfer[];
  totalCents: number;
  paidCentsByUser: Map<string, number>;
}

/** Per-request DataLoaders — batch N+1 lookups into single queries. */
export function createLoaders(db: Db, viewerId: string | null) {
  const loaders = {
    placeById: new DataLoader<string, Place | null>(async (ids) => {
      const rows = await db.place.findMany({ where: { id: { in: [...ids] } } });
      const byId = new Map(rows.map((p) => [p.id, p]));
      return ids.map((id) => byId.get(id) ?? null);
    }),

    userById: new DataLoader<string, User | null>(async (ids) => {
      const users = await db.user.findMany({ where: { id: { in: [...ids] } } });
      const byId = new Map(users.map((u) => [u.id, u]));
      return ids.map((id) => byId.get(id) ?? null);
    }),

    voteCountByActivity: new DataLoader<string, number>(async (ids) => {
      const rows = await db.vote.groupBy({
        by: ['activityId'],
        where: { activityId: { in: [...ids] } },
        _count: { _all: true },
      });
      const byId = new Map(rows.map((r) => [r.activityId, r._count._all]));
      return ids.map((id) => byId.get(id) ?? 0);
    }),

    /** Who voted for each activity, oldest vote first. */
    votersByActivity: new DataLoader<string, User[]>(async (ids) => {
      const rows = await db.vote.findMany({
        where: { activityId: { in: [...ids] } },
        include: { user: true },
        orderBy: { createdAt: 'asc' },
      });
      return ids.map((id) => rows.filter((r) => r.activityId === id).map((r) => r.user));
    }),

    viewerVoted: new DataLoader<string, boolean>(async (ids) => {
      if (!viewerId) return ids.map(() => false);
      const rows = await db.vote.findMany({
        where: { userId: viewerId, activityId: { in: [...ids] } },
        select: { activityId: true },
      });
      const voted = new Set(rows.map((r) => r.activityId));
      return ids.map((id) => voted.has(id));
    }),

    /** Everyone's in or out on each plan, in the order they answered. */
    attendanceByActivity: new DataLoader<string, { user: User; joining: boolean }[]>(
      async (ids) => {
        const rows = await db.attendance.findMany({
          where: { activityId: { in: [...ids] } },
          include: { user: true },
          orderBy: { answeredAt: 'asc' },
        });
        return ids.map((id) => rows.filter((r) => r.activityId === id));
      },
    ),

    splitsByExpense: new DataLoader<string, ExpenseSplit[]>(async (ids) => {
      const rows = await db.expenseSplit.findMany({ where: { expenseId: { in: [...ids] } } });
      return ids.map((id) => rows.filter((r) => r.expenseId === id));
    }),

    tripById: new DataLoader<string, Trip | null>(async (ids) => {
      const trips = await db.trip.findMany({ where: { id: { in: [...ids] } } });
      return ids.map((id) => trips.find((t) => t.id === id) ?? null);
    }),

    dayById: new DataLoader<string, Day | null>(async (ids) => {
      const days = await db.day.findMany({ where: { id: { in: [...ids] } } });
      return ids.map((id) => days.find((d) => d.id === id) ?? null);
    }),

    /** All bookings of a trip with their legs, in time order (undated last). */
    bookingsByTrip: new DataLoader<string, BookingModel[]>(async (tripIds) => {
      const rows = await db.booking.findMany({
        where: { tripId: { in: [...tripIds] } },
        include: { segments: { orderBy: { position: 'asc' } } },
        orderBy: [{ startsAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      });
      return tripIds.map((id) => rows.filter((r) => r.tripId === id));
    }),

    /** Member user ids of each trip (who may be listed as a rental car's driver). */
    memberIdsByTrip: new DataLoader<string, Set<string>>(async (tripIds) => {
      const rows = await db.tripMember.findMany({
        where: { tripId: { in: [...tripIds] } },
        select: { tripId: true, userId: true },
      });
      return tripIds.map((id) => new Set(rows.filter((r) => r.tripId === id).map((r) => r.userId)));
    }),

    attachmentsByBooking: new DataLoader<string, Attachment[]>(async (ids) => {
      const rows = await db.attachment.findMany({
        where: { bookingId: { in: [...ids] } },
        orderBy: { createdAt: 'asc' },
      });
      return ids.map((id) => rows.filter((r) => r.bookingId === id));
    }),

    /**
     * The viewer's own view of a trip's spending (the Mine tab): their personal expenses plus the
     * shared ones they have a share in, newest first, without settlements.
     */
    myExpensesByTrip: new DataLoader<string, ExpenseModel[]>(async (tripIds) => {
      if (!viewerId) return tripIds.map(() => []);
      const rows = await db.expense.findMany({
        where: {
          AND: [
            { OR: tripIds.map((tripId) => visibleExpenses(tripId, viewerId)) },
            { category: { not: SETTLEMENT_CATEGORY } },
            { splits: { some: { userId: viewerId, amount: { gt: 0 } } } },
          ],
        },
        include: { splits: true },
        orderBy: [{ spentAt: 'desc' }, { createdAt: 'desc' }],
      });
      return tripIds.map((id) => rows.filter((r) => r.tripId === id));
    }),

    /** The categories each trip added, by name. */
    categoriesByTrip: new DataLoader<string, TripCategory[]>(async (tripIds) => {
      const rows = await db.tripCategory.findMany({
        where: { tripId: { in: [...tripIds] } },
        orderBy: { nameKey: 'asc' },
      });
      return tripIds.map((id) => rows.filter((r) => r.tripId === id));
    }),

    /** Expenses per category name on each trip: shared ones and the viewer's own personal ones. */
    categoryCountsByTrip: new DataLoader<string, Map<string, { all: number; personal: number }>>(
      async (tripIds) => {
        const rows = await db.expense.groupBy({
          by: ['tripId', 'category', 'personal'],
          where: {
            tripId: { in: [...tripIds] },
            OR: [{ personal: false }, ...(viewerId ? [{ paidById: viewerId }] : [])],
          },
          _count: { _all: true },
        });
        return tripIds.map((id) => {
          const counts = new Map<string, { all: number; personal: number }>();
          for (const r of rows.filter((row) => row.tripId === id)) {
            const { all, personal } = counts.get(r.category) ?? { all: 0, personal: 0 };
            const n = r._count._all;
            counts.set(r.category, { all: all + n, personal: personal + (r.personal ? n : 0) });
          }
          return counts;
        });
      },
    ),

    /** The viewer's personal budget on each trip (in its currency); null when they have none. */
    myBudgetByTrip: new DataLoader<string, Prisma.Decimal | null>(async (tripIds) => {
      if (!viewerId) return tripIds.map(() => null);
      const rows = await db.tripMember.findMany({
        where: { tripId: { in: [...tripIds] }, userId: viewerId },
        select: { tripId: true, personalBudget: true },
      });
      return tripIds.map((id) => rows.find((r) => r.tripId === id)?.personalBudget ?? null);
    }),

    /** Everything money-related for a trip (the group's expenses only), once per request. */
    ledgerByTrip: new DataLoader<string, Ledger>(async (tripIds) =>
      Promise.all(
        tripIds.map(async (tripId) => {
          const [expenses, members] = await Promise.all([
            db.expense.findMany({
              where: visibleExpenses(tripId),
              include: { splits: true },
              orderBy: [{ spentAt: 'desc' }, { createdAt: 'desc' }],
            }),
            db.tripMember.findMany({ where: { tripId }, select: { userId: true } }),
          ]);
          // Everything is added up in the trip's currency: each expense's converted amount, shared
          // out in proportion to its splits (which are in the expense's own currency).
          const ledgerRows = expenses.map((e) => {
            const amountCents = decimalToCents(e.tripAmount);
            const shares = e.splits.map((s) => ({
              userId: s.userId,
              cents: decimalToCents(s.amount),
            }));
            const sharesTotal = shares.reduce((a, s) => a + s.cents, 0);
            return {
              paidById: e.paidById,
              amountCents,
              shares: sharesTotal === amountCents ? shares : convertShares(shares, amountCents),
              isSettlement: e.category === SETTLEMENT_CATEGORY,
            };
          });
          const balances = computeBalances(
            ledgerRows,
            members.map((m) => m.userId),
          );
          const paidCentsByUser = new Map<string, number>();
          let totalCents = 0;
          for (const r of ledgerRows) {
            if (r.isSettlement) continue;
            totalCents += r.amountCents;
            paidCentsByUser.set(r.paidById, (paidCentsByUser.get(r.paidById) ?? 0) + r.amountCents);
          }
          return {
            expenses,
            balances,
            settlements: settleUp(balances),
            totalCents,
            paidCentsByUser,
          };
        }),
      ),
    ),
  };

  return {
    ...loaders,
    /** Where every booking and plan sits on the trip's days, composed once per request. */
    itineraryByTrip: new DataLoader<string, Itinerary | null>(async (tripIds) => {
      const ids = [...tripIds];
      const [trips, days, bookings, plans] = await Promise.all([
        loaders.tripById.loadMany(ids),
        db.day.findMany({ where: { tripId: { in: ids } } }),
        loaders.bookingsByTrip.loadMany(ids),
        db.activity.findMany({
          where: { tripId: { in: ids }, status: 'SCHEDULED', dayId: { not: null } },
          orderBy: { position: 'asc' },
        }),
      ]);
      return ids.map((tripId, i) => {
        const trip = trips[i];
        const tripBookings = bookings[i];
        if (!trip || trip instanceof Error) return null;
        if (tripBookings instanceof Error) throw tripBookings;
        return composeItinerary({
          trip,
          days: days.filter((d) => d.tripId === tripId),
          bookings: tripBookings ?? [],
          plans: plans.filter((p) => p.tripId === tripId),
        });
      });
    }),
  };
}

export type Loaders = ReturnType<typeof createLoaders>;
