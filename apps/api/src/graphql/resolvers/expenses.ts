import { GraphQLError } from 'graphql';
import { convertCents, formatRate, normaliseCurrency, parseRate } from '../../lib/fx.js';
import { savedCategory } from '../../lib/categories.js';
import { budgetSpending, budgetStatus, tallyMyCosts } from '../../lib/budget.js';
import { spendingStats, type SpendingBucket, type StatsExpense } from '../../lib/stats.js';
import { computeShares, decimalToCents, fromCents, MoneyError, toCents } from '../../lib/money.js';
import { dateKey, localDate } from '../../lib/time.js';
import type { AddExpenseInput, Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, forbidden, requireTripRole, requireViewer } from '../errors.js';
import { SETTLEMENT_CATEGORY } from '../loaders.js';
import { publishTripEvent } from '../pubsub.js';

const user = async (ctx: Context, id: string) => {
  const u = await ctx.loaders.userById.load(id);
  if (!u) throw new Error(`User ${id} not found`);
  return u;
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

const orNullCents = (cents: number | null) => (cents === null ? null : fromCents(cents));

/** A day's or Before / After's spending as decimal strings (`DaySpending` and `SpendingBucket`). */
const bucketFields = {
  counted: (b: SpendingBucket) => fromCents(b.countedCents),
  leftOut: (b: SpendingBucket) => fromCents(b.leftOutCents),
};

/** The trip's first and last day and today in its time zone, as the stats and budget take them. */
const tripDays = (trip: { startDate: Date; endDate: Date; timeZone: string }) => ({
  startDate: dateKey(trip.startDate),
  endDate: dateKey(trip.endDate),
  today: localDate(new Date(), trip.timeZone),
});

/** The rate into the trip's currency: the one given, or the day's reference rate. */
async function rateFor(
  ctx: Context,
  currency: string,
  tripCurrency: string,
  given: string | null | undefined,
  day: Date,
): Promise<string> {
  if (currency === tripCurrency) return '1';
  if (given?.trim()) return formatRate(parseRate(given));
  let found;
  try {
    found = await ctx.rates.rate(currency, tripCurrency, isoDay(day));
  } catch (err) {
    console.warn('Exchange rate lookup failed:', err instanceof Error ? err.message : err);
    throw badInput(`Couldn't look up the ${currency} → ${tripCurrency} rate. Enter it yourself.`);
  }
  if (!found) {
    throw badInput(`There's no published rate for ${currency}. Enter the exchange rate yourself.`);
  }
  return found.rate;
}

type ExpenseFields = Omit<AddExpenseInput, 'tripId' | 'personal' | 'excludeFromBudget'>;

/**
 * Who pays and shares an expense. A personal one is always the viewer's alone: they pay it and
 * owe all of it (one EXACT split), whatever else the input says. A shared one needs all three.
 */
function payment(ctx: Context, input: ExpenseFields, personal: boolean) {
  if (personal) {
    const viewer = requireViewer(ctx);
    return {
      paidById: viewer,
      splitMethod: 'EXACT' as const,
      splits: [{ userId: viewer, value: input.amount }],
    };
  }
  const { paidById, splitMethod, splits } = input;
  if (!paidById) throw badInput('Choose who paid.');
  if (!splitMethod || !splits?.length) throw badInput('Choose who the expense is split between.');
  return { paidById, splitMethod, splits };
}

/**
 * Checks an added or edited expense and works out what's stored: the shares, the rate and the
 * amount in the trip's currency. `kept` is the saved rate, used when an edit leaves the currency
 * and the day alone and gives no rate.
 */
async function prepareExpense(
  ctx: Context,
  tripId: string,
  fields: ExpenseFields,
  personal: boolean,
  kept?: { currency: string; day: string; rate: string },
) {
  const description = fields.description.trim();
  if (!description) throw badInput('Description is required.');
  const own = await ctx.loaders.categoriesByTrip.load(tripId);
  const category = savedCategory(fields.category, own);
  if (personal && category === SETTLEMENT_CATEGORY) {
    throw badInput("A recorded payment can't be personal.");
  }
  const input = { ...fields, ...payment(ctx, fields, personal) };

  const memberIds = new Set(
    (await ctx.db.tripMember.findMany({ where: { tripId }, select: { userId: true } })).map(
      (m) => m.userId,
    ),
  );
  if (!memberIds.has(input.paidById)) throw badInput('The payer must be a trip member.');
  if (input.splits.some((s) => !memberIds.has(s.userId))) {
    throw badInput('Everyone in the split must be a trip member.');
  }

  const trip = await ctx.loaders.tripById.load(tripId);
  if (!trip) throw new GraphQLError('Trip not found', { extensions: { code: 'NOT_FOUND' } });
  // A spending day is stored as that calendar day at noon UTC (as the apps send a picked date),
  // so the budget and stats read it back with `isoDay`. No date: today in the trip's time zone.
  const spentAt =
    input.spentAt ?? new Date(`${localDate(new Date(), trip.timeZone)}T12:00:00.000Z`);

  try {
    const totalCents = toCents(input.amount);
    const shares = computeShares(totalCents, input.splitMethod, input.splits);
    const currency = input.currency?.trim() ? normaliseCurrency(input.currency) : trip.currency;
    const keepRate =
      kept &&
      !input.exchangeRate?.trim() &&
      kept.currency === currency &&
      kept.day === isoDay(spentAt);
    const rate = keepRate
      ? kept.rate
      : await rateFor(ctx, currency, trip.currency, input.exchangeRate, spentAt);
    const tripCents = convertCents(totalCents, rate);
    if (tripCents <= 0) throw new MoneyError(`That's less than 0.01 ${trip.currency}.`);
    const percentOf = new Map(input.splits.map((s) => [s.userId, s.value ?? '0']));
    return {
      description,
      paidById: input.paidById,
      category,
      amount: fromCents(totalCents),
      currency,
      exchangeRate: rate,
      tripAmount: fromCents(tripCents),
      splitMethod: input.splitMethod,
      spentAt,
      personal,
      splits: shares
        .filter((s) => s.cents > 0)
        .map((s) => ({
          userId: s.userId,
          amount: fromCents(s.cents),
          percent:
            input.splitMethod === 'PERCENT' ? fromCents(toCents(percentOf.get(s.userId)!)) : null,
        })),
    };
  } catch (err) {
    if (err instanceof MoneyError) throw badInput(err.message);
    throw err;
  }
}

/** A budget amount in cents (more than zero), or null when it's left empty to remove it. */
function budgetCents(budget: string | null | undefined): number | null {
  if (!budget?.trim()) return null;
  let cents: number;
  try {
    cents = toCents(budget.trim());
  } catch (err) {
    if (err instanceof MoneyError) throw badInput('Enter the budget as a number, like 1500.');
    throw err;
  }
  if (cents <= 0) throw badInput('The budget must be more than zero.');
  return cents;
}

const expenseNotFound = () =>
  new GraphQLError('Expense not found', { extensions: { code: 'NOT_FOUND' } });

/**
 * Refuses an expense left out of the group budget that can't be: recorded payments never are,
 * and a personal expense is never in the group budget to begin with.
 */
function assertBudgetExclusionAllowed(e: {
  category: string;
  personal: boolean;
  excludeFromBudget: boolean;
}): void {
  if (!e.excludeFromBudget) return;
  if (e.category === SETTLEMENT_CATEGORY) {
    throw badInput("A recorded payment can't be left out of the budget.");
  }
  if (e.personal) {
    throw badInput("A personal expense can't be left out of the budget.");
  }
}

/**
 * Only the payer or the trip's owner may change or delete a shared expense; only its payer, at
 * any role, a personal one. Someone else's personal expense reads as not found, never forbidden,
 * so its existence isn't revealed.
 */
async function requireExpenseEditor(ctx: Context, id: string) {
  const expense = await ctx.db.expense.findUnique({ where: { id } });
  if (!expense) throw expenseNotFound();
  if (expense.personal) {
    if (!ctx.viewerId || expense.paidById !== ctx.viewerId) throw expenseNotFound();
    await requireTripRole(ctx, expense.tripId);
    return expense;
  }
  const role = await requireTripRole(ctx, expense.tripId, 'EDITOR');
  if (role !== 'OWNER' && expense.paidById !== ctx.viewerId) {
    throw forbidden('Only the payer or the trip owner can change this expense.');
  }
  return expense;
}

/**
 * Only an expense's payer may switch it between shared and personal, never the trip's owner on
 * their behalf. Sharing a personal expense creates a group expense, so it needs an editor.
 */
async function requireSwitch(
  ctx: Context,
  expense: { tripId: string; paidById: string; personal: boolean },
) {
  if (expense.paidById !== ctx.viewerId) {
    throw forbidden('Only the payer can switch this expense between shared and personal.');
  }
  if (expense.personal) await requireTripRole(ctx, expense.tripId, 'EDITOR');
}

/** The viewer's home currency, when it differs from the trip's (null otherwise). */
async function homeCurrencyFor(ctx: Context, tripCurrency: string): Promise<string | null> {
  if (!ctx.viewerId) return null;
  const home = (await ctx.loaders.userById.load(ctx.viewerId))?.homeCurrency ?? null;
  return home && home !== tripCurrency ? home : null;
}

/** A trip-currency → home-currency rate for a day; null when there's none (or the lookup fails). */
async function homeRateOn(ctx: Context, from: string, to: string, day: string) {
  try {
    return await ctx.rates.rate(from, to, day);
  } catch (err) {
    console.warn('Home currency rate lookup failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

export const expenseResolvers: Resolvers = {
  Query: {
    exchangeRate: async (_p, { tripId, currency, date }, ctx) => {
      await requireTripRole(ctx, tripId);
      const trip = await ctx.loaders.tripById.load(tripId);
      if (!trip) throw new GraphQLError('Trip not found', { extensions: { code: 'NOT_FOUND' } });
      let code: string;
      try {
        code = normaliseCurrency(currency);
      } catch (err) {
        if (err instanceof MoneyError) throw badInput(err.message);
        throw err;
      }
      const day = isoDay(date ?? new Date());
      try {
        const found = await ctx.rates.rate(code, trip.currency, day);
        return found ? { rate: found.rate, date: new Date(`${found.date}T00:00:00Z`) } : null;
      } catch (err) {
        console.warn('Exchange rate lookup failed:', err instanceof Error ? err.message : err);
        return null;
      }
    },
  },

  User: {
    homeCurrency: (u, _a, ctx) => (u.id === ctx.viewerId ? u.homeCurrency : null),
    language: (u, _a, ctx) => (u.id === ctx.viewerId ? (u.language ?? null) : null),
  },

  Trip: {
    budget: (trip) => trip.budget?.toFixed(2) ?? null,
    homeRate: async (trip, _a, ctx) => {
      const home = await homeCurrencyFor(ctx, trip.currency);
      if (!home) return null;
      const found = await homeRateOn(
        ctx,
        trip.currency,
        home,
        localDate(new Date(), trip.timeZone),
      );
      return found
        ? { currency: home, rate: found.rate, date: new Date(`${found.date}T00:00:00Z`) }
        : null;
    },
    expenses: async (trip, _a, ctx) => (await ctx.loaders.ledgerByTrip.load(trip.id)).expenses,
    myExpenses: (trip, _a, ctx) => ctx.loaders.myExpensesByTrip.load(trip.id),
    mySpending: async (trip, _a, ctx) => {
      const [expenses, budget] = await Promise.all([
        ctx.loaders.myExpensesByTrip.load(trip.id),
        ctx.loaders.myBudgetByTrip.load(trip.id),
      ]);
      const mine = tallyMyCosts(
        expenses.map((e) => ({
          day: isoDay(e.spentAt),
          tripCents: decimalToCents(e.tripAmount),
          personal: e.personal,
          category: e.category,
          excludeFromBudget: e.excludeFromBudget,
          shares: (e.splits ?? []).map((s) => ({
            userId: s.userId,
            cents: decimalToCents(s.amount),
          })),
        })),
        ctx.viewerId ?? '',
      );
      const days = tripDays(trip);
      const budgetCents = budget ? decimalToCents(budget) : null;
      return {
        personalCents: mine.personalCents,
        groupShareCents: mine.groupShareCents,
        stats: spendingStats({ expenses: mine.expenses, ...days, budgetCents }),
        budget:
          budgetCents === null
            ? null
            : budgetStatus({ budgetCents, spending: budgetSpending(mine.expenses), ...days }),
      };
    },
    expenseSummary: async (trip, _a, ctx) => {
      const ledger = await ctx.loaders.ledgerByTrip.load(trip.id);
      const viewer = ctx.viewerId ?? '';
      const spent: StatsExpense[] = ledger.expenses
        .filter((e) => e.category !== SETTLEMENT_CATEGORY)
        .map((e) => ({
          day: isoDay(e.spentAt),
          cents: decimalToCents(e.tripAmount),
          category: e.category,
          countsForBudget: !e.excludeFromBudget,
        }));
      const days = tripDays(trip);
      const budgetCents = trip.budget ? decimalToCents(trip.budget) : null;
      return {
        totalCents: ledger.totalCents,
        viewerPaidCents: ledger.paidCentsByUser.get(viewer) ?? 0,
        viewerBalanceCents: ledger.balances.get(viewer) ?? 0,
        expenseCount: spent.length,
        budget:
          budgetCents === null
            ? null
            : budgetStatus({ budgetCents, spending: budgetSpending(spent), ...days }),
        stats: spendingStats({ expenses: spent, ...days, budgetCents }),
      };
    },
    balances: async (trip, _a, ctx) => {
      const ledger = await ctx.loaders.ledgerByTrip.load(trip.id);
      return [...ledger.balances].map(([userId, cents]) => ({ userId, cents }));
    },
    settlements: async (trip, _a, ctx) =>
      (await ctx.loaders.ledgerByTrip.load(trip.id)).settlements,
  },

  Expense: {
    amount: (e) => e.amount.toFixed(2),
    exchangeRate: (e) => formatRate(parseRate(e.exchangeRate.toFixed(8))),
    tripAmount: (e) => e.tripAmount.toFixed(2),
    homeAmount: async (e, _a, ctx) => {
      const trip = await ctx.loaders.tripById.load(e.tripId);
      if (!trip) return null;
      const home = await homeCurrencyFor(ctx, trip.currency);
      if (!home) return null;
      // Rates are cached per day, so a list of expenses asks once per day it covers.
      const found = await homeRateOn(ctx, trip.currency, home, isoDay(e.spentAt));
      return found ? fromCents(convertCents(decimalToCents(e.tripAmount), found.rate)) : null;
    },
    paidBy: (e, _a, ctx) => user(ctx, e.paidById),
    splits: (e, _a, ctx) => e.splits ?? ctx.loaders.splitsByExpense.load(e.id),
    viewerShare: async (e, _a, ctx) => {
      const splits = e.splits ?? (await ctx.loaders.splitsByExpense.load(e.id));
      const mine = splits.find((s) => s.userId === ctx.viewerId);
      return mine ? mine.amount.toFixed(2) : '0.00';
    },
    isSettlement: (e) => e.category === SETTLEMENT_CATEGORY,
  },
  ExpenseSplit: {
    user: (s, _a, ctx) => user(ctx, s.userId),
    amount: (s) => s.amount.toFixed(2),
    percent: (s) => (s.percent ? s.percent.toFixed(2).replace(/\.?0+$/, '') : null),
  },
  BudgetStatus: {
    total: (b) => fromCents(b.totalCents),
    spent: (b) => fromCents(b.spentCents),
    remaining: (b) => fromCents(b.remainingCents),
    perDay: (b) => (b.perDayCents === null ? null : fromCents(b.perDayCents)),
    leftToday: (b) => (b.leftTodayCents === null ? null : fromCents(b.leftTodayCents)),
  },
  MySpending: {
    personal: (s) => fromCents(s.personalCents),
    groupShare: (s) => fromCents(s.groupShareCents),
    total: (s) => fromCents(s.personalCents + s.groupShareCents),
  },
  SpendingStats: {
    total: (s) => fromCents(s.totalCents),
    leftOut: (s) => fromCents(s.leftOutCents),
    budgetPerDay: (s) => orNullCents(s.budgetPerDayCents),
    averagePerDay: (s) => orNullCents(s.averagePerDayCents),
  },
  NotInAverage: {
    beforeTrip: (n) => fromCents(n.beforeTripCents),
    laterDays: (n) => fromCents(n.laterDaysCents),
    afterTrip: (n) => fromCents(n.afterTripCents),
  },
  DaySpending: bucketFields,
  SpendingBucket: bucketFields,
  CategorySpending: {
    amount: (c) => fromCents(c.cents),
  },
  ExpenseSummary: {
    total: (s) => fromCents(s.totalCents),
    viewerPaid: (s) => fromCents(s.viewerPaidCents),
    viewerBalance: (s) => fromCents(s.viewerBalanceCents),
  },
  Balance: {
    user: (b, _a, ctx) => user(ctx, b.userId),
    amount: (b) => fromCents(b.cents),
  },
  Settlement: {
    from: (s, _a, ctx) => user(ctx, s.fromId),
    to: (s, _a, ctx) => user(ctx, s.toId),
    amount: (s) => fromCents(s.cents),
  },

  Mutation: {
    addExpense: async (_p, { input: { tripId, personal, excludeFromBudget, ...input } }, ctx) => {
      // Any member keeps their own personal expenses; shared ones need an editor.
      await requireTripRole(ctx, tripId, personal ? undefined : 'EDITOR');
      const { splits, ...prepared } = await prepareExpense(ctx, tripId, input, !!personal);
      const fields = { ...prepared, excludeFromBudget: excludeFromBudget ?? false };
      assertBudgetExclusionAllowed(fields);
      // Expense + splits are written atomically.
      const expense = await ctx.db.expense.create({
        data: { tripId, ...fields, splits: { create: splits } },
        include: { splits: true },
      });
      // A personal expense changes nothing the group sees, so the group isn't told.
      if (!expense.personal) {
        await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      }
      return expense;
    },

    updateExpense: async (_p, { input: { id, personal, excludeFromBudget, ...input } }, ctx) => {
      const existing = await requireExpenseEditor(ctx, id);
      if (existing.category === SETTLEMENT_CATEGORY) {
        throw badInput("A recorded payment can't be edited. Delete it and record it again.");
      }
      const becomesPersonal = personal ?? existing.personal;
      const switching = becomesPersonal !== existing.personal;
      if (switching) await requireSwitch(ctx, existing);
      const { splits, ...prepared } = await prepareExpense(
        ctx,
        existing.tripId,
        input,
        becomesPersonal,
        {
          currency: existing.currency,
          day: isoDay(existing.spentAt),
          rate: formatRate(parseRate(existing.exchangeRate.toFixed(8))),
        },
      );
      // Unsent, it stays as it was; a switch to personal clears it.
      const fields = {
        ...prepared,
        excludeFromBudget:
          excludeFromBudget ?? (becomesPersonal ? false : existing.excludeFromBudget),
      };
      assertBudgetExclusionAllowed(fields);
      // The expense and its new split replace the old ones in one write.
      const expense = await ctx.db.expense.update({
        where: { id },
        data: { ...fields, splits: { deleteMany: {}, create: splits } },
        include: { splits: true },
      });
      // A switch adds or removes a group expense, so the group hears about it either way.
      if (!expense.personal || switching) {
        await publishTripEvent(existing.tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      }
      return expense;
    },

    deleteExpense: async (_p, { id }, ctx) => {
      const expense = await requireExpenseEditor(ctx, id);
      await ctx.db.expense.delete({ where: { id } });
      if (!expense.personal) {
        await publishTripEvent(expense.tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      }
      return true;
    },

    setHomeCurrency: async (_p, { currency }, ctx) => {
      const userId = requireViewer(ctx);
      let code: string | null = null;
      if (currency?.trim()) {
        try {
          code = normaliseCurrency(currency);
        } catch (err) {
          if (err instanceof MoneyError) throw badInput(err.message);
          throw err;
        }
      }
      const user = await ctx.db.user.update({
        where: { id: userId },
        data: { homeCurrency: code },
      });
      ctx.loaders.userById.clear(userId);
      return user;
    },

    setTripBudget: async (_p, { tripId, budget }, ctx) => {
      await requireTripRole(ctx, tripId, 'EDITOR');
      const cents = budgetCents(budget);
      const trip = await ctx.db.trip.update({
        where: { id: tripId },
        data: { budget: cents === null ? null : fromCents(cents) },
      });
      ctx.loaders.tripById.clear(tripId);
      await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      return trip;
    },

    setMyBudget: async (_p, { tripId, budget }, ctx) => {
      // Any member keeps their own budget; nobody else sees it, so the group isn't told.
      await requireTripRole(ctx, tripId);
      const userId = requireViewer(ctx);
      const cents = budgetCents(budget);
      await ctx.db.tripMember.update({
        where: { tripId_userId: { tripId, userId } },
        data: { personalBudget: cents === null ? null : fromCents(cents) },
      });
      ctx.loaders.myBudgetByTrip.clear(tripId);
      const trip = await ctx.loaders.tripById.load(tripId);
      if (!trip) throw new GraphQLError('Trip not found', { extensions: { code: 'NOT_FOUND' } });
      return trip;
    },
  },
};
