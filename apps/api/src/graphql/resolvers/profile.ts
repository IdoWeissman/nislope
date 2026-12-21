import { z } from 'zod';
import { isDemoAccount } from '../../auth/demo.js';
import { MoneyError } from '../../lib/money.js';
import { normaliseCurrency } from '../../lib/fx.js';
import type { Language, Resolvers } from '../__generated__/resolvers-types.js';
import { badInput, requireViewer } from '../errors.js';
import { publishTripEvent } from '../pubsub.js';

const Name = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(60, 'Use at most 60 characters for your name.');

/**
 * Settings (rules §2 · 19): the signed-in person's own profile and preferences. Each field is
 * optional, so a new setting is one more field here and on the input.
 */
export const profileResolvers: Resolvers = {
  Mutation: {
    updateProfile: async (_p, { input }, ctx) => {
      const userId = requireViewer(ctx);
      const user = await ctx.db.user.findUniqueOrThrow({ where: { id: userId } });
      const data: { name?: string; homeCurrency?: string | null; language?: Language | null } = {};

      if (input.name !== undefined) {
        const parsed = Name.safeParse(input.name ?? '');
        if (!parsed.success) throw badInput(parsed.error.issues[0]!.message);
        if (parsed.data !== user.name) {
          if (isDemoAccount(user.email))
            throw badInput("The Demo account's name can't be changed.");
          data.name = parsed.data;
        }
      }
      if (input.homeCurrency !== undefined) {
        const raw = input.homeCurrency?.trim();
        try {
          data.homeCurrency = raw ? normaliseCurrency(raw) : null;
        } catch (err) {
          if (err instanceof MoneyError) throw badInput(err.message);
          throw err;
        }
      }

      if (input.language !== undefined) data.language = input.language;

      const saved = await ctx.db.user.update({ where: { id: userId }, data });
      ctx.loaders.userById.clear(userId);
      if (data.name !== undefined) {
        // Other members see the name on avatars, expenses and votes: let their screens refetch.
        const trips = await ctx.db.tripMember.findMany({
          where: { userId },
          select: { tripId: true },
        });
        await Promise.all(
          trips.map((t) => publishTripEvent(t.tripId, 'MEMBER_CHANGED', { actorId: userId })),
        );
      }
      return saved;
    },
  },
};
