import { GraphQLError } from 'graphql';
import { Prisma } from '../../generated/prisma/client.js';
import {
  categoryKey,
  cleanCategoryName,
  isUsualCategory,
  MAX_CATEGORY_NAME,
  MAX_TRIP_CATEGORIES,
  savedCategory,
  USUAL_CATEGORIES,
} from '../../lib/categories.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, requireTripRole } from '../errors.js';
import { publishTripEvent } from '../pubsub.js';

const notFound = () =>
  new GraphQLError('Category not found', { extensions: { code: 'NOT_FOUND' } });

const nameTaken = () => badInput('This trip already has a category with that name.');

function categoryName(input: string) {
  const name = cleanCategoryName(input);
  if (!name) throw badInput('Give the category a name.');
  if ([...name].length > MAX_CATEGORY_NAME) {
    throw badInput(`A category name can be up to ${MAX_CATEGORY_NAME} characters.`);
  }
  if (isUsualCategory(name)) throw nameTaken();
  return { name, nameKey: categoryKey(name) };
}

/** Two people can add the same name at once; the unique index decides, in the same words. */
async function orNameTaken<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw nameTaken();
    }
    throw err;
  }
}

async function requireCategoryEditor(ctx: Context, id: string) {
  const category = await ctx.db.tripCategory.findUnique({ where: { id } });
  if (!category) {
    throw notFound();
  }
  await requireTripRole(ctx, category.tripId, 'EDITOR');
  return category;
}

/**
 * Holds the categories until the transaction ends and gives their names as they are now, so
 * renaming and deleting at the same time can't leave expenses under a name that is gone. Always
 * locked in the same order, so two of these never wait for each other.
 */
async function lockedNames(tx: Prisma.TransactionClient, ids: string[]) {
  const rows = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT "id", "name" FROM "TripCategory" WHERE "id" IN (${Prisma.join(ids)})
    ORDER BY "id" FOR UPDATE`;
  return ids.map((id) => {
    const row = rows.find((r) => r.id === id);
    if (!row) throw notFound();
    return row.name;
  });
}

export const categoryResolvers: Resolvers = {
  Trip: {
    categories: (trip, _a, ctx) => ctx.loaders.categoriesByTrip.load(trip.id),
  },

  TripCategory: {
    expenseCount: async (category, _a, ctx) =>
      (await ctx.loaders.categoryCountsByTrip.load(category.tripId)).get(category.name)?.all ?? 0,
    personalCount: async (category, _a, ctx) =>
      (await ctx.loaders.categoryCountsByTrip.load(category.tripId)).get(category.name)?.personal ??
      0,
  },

  Mutation: {
    addTripCategory: async (_p, { input: { tripId, name, icon, color } }, ctx) => {
      await requireTripRole(ctx, tripId, 'EDITOR');
      const named = categoryName(name);
      if ((await ctx.db.tripCategory.count({ where: { tripId } })) >= MAX_TRIP_CATEGORIES) {
        throw badInput(`A trip can have up to ${MAX_TRIP_CATEGORIES} categories of its own.`);
      }
      const category = await orNameTaken(
        ctx.db.tripCategory.create({ data: { tripId, ...named, icon, color } }),
      );
      await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      return category;
    },

    updateTripCategory: async (_p, { input: { id, name, icon, color } }, ctx) => {
      const { tripId } = await requireCategoryEditor(ctx, id);
      const named = categoryName(name);
      // Expenses hold the category's name, so a rename carries them along, everyone's personal
      // ones included (nobody is told about those: only their category's name changes).
      const category = await orNameTaken(
        ctx.db.$transaction(async (tx) => {
          const [was] = await lockedNames(tx, [id]);
          await tx.expense.updateMany({
            where: { tripId, category: was },
            data: { category: named.name },
          });
          return tx.tripCategory.update({ where: { id }, data: { ...named, icon, color } });
        }),
      );
      await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      return category;
    },

    deleteTripCategory: async (_p, { id, moveTo }, ctx) => {
      const { tripId } = await requireCategoryEditor(ctx, id);
      const own = await ctx.loaders.categoriesByTrip.load(tripId);
      const target = savedCategory(moveTo, own);
      const targetOwn = own.find((c) => c.name === target);
      if (targetOwn?.id === id || (!targetOwn && !USUAL_CATEGORIES.includes(target))) {
        throw badInput('Choose another category for its expenses.');
      }
      await ctx.db.$transaction(async (tx) => {
        const [was, to] = await lockedNames(tx, targetOwn ? [id, targetOwn.id] : [id]);
        await tx.expense.updateMany({
          where: { tripId, category: was },
          data: { category: to ?? target },
        });
        await tx.tripCategory.delete({ where: { id } });
      });
      await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      return true;
    },
  },
};
