import { GraphQLError } from 'graphql';
import { Prisma } from '../../generated/prisma/client.js';
import {
  categoryKey,
  cleanCategoryName,
  isUsualCategory,
  MAX_CATEGORY_NAME,
  MAX_TRIP_CATEGORIES,
  OTHER_CATEGORY,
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
 * Holds the category until the transaction ends and gives its name as it is now, so renaming and
 * deleting it at the same time can't leave expenses under a name that is gone.
 */
async function lockedName(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<{ name: string }[]>`
    SELECT "name" FROM "TripCategory" WHERE "id" = ${id} FOR UPDATE`;
  if (!row) throw notFound();
  return row.name;
}

export const categoryResolvers: Resolvers = {
  Trip: {
    categories: (trip, _a, ctx) => ctx.loaders.categoriesByTrip.load(trip.id),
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
          const was = await lockedName(tx, id);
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

    deleteTripCategory: async (_p, { id }, ctx) => {
      const { tripId } = await requireCategoryEditor(ctx, id);
      await ctx.db.$transaction(async (tx) => {
        const was = await lockedName(tx, id);
        await tx.expense.updateMany({
          where: { tripId, category: was },
          data: { category: OTHER_CATEGORY },
        });
        await tx.tripCategory.delete({ where: { id } });
      });
      await publishTripEvent(tripId, 'EXPENSE_CHANGED', { actorId: ctx.viewerId });
      return true;
    },
  },
};
