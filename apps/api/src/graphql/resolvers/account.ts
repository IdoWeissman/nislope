import { randomBytes } from 'node:crypto';
import { isDemoAccount } from '../../auth/demo.js';
import { hashPassword, verifyPassword } from '../../auth/passwords.js';
import { AUTH_COOKIE } from '../../auth/tokens.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import { badInput, requireViewer } from '../errors.js';
import { publishTripEvent } from '../pubsub.js';

/** What a deleted account is shown as in the trips it shared. */
export const DELETED_NAME = 'Deleted user';

/**
 * Account deletion (Google Play's requirement, and the privacy policy's promise). The user row is
 * kept but emptied, because shared trips still point at it: who paid an expense, who added a
 * booking. Everything that identifies the person (name, email, password) is replaced.
 */
export const accountResolvers: Resolvers = {
  Mutation: {
    deleteAccount: async (_p, { password }, ctx) => {
      const userId = requireViewer(ctx);
      const user = await ctx.db.user.findUniqueOrThrow({ where: { id: userId } });
      if (isDemoAccount(user.email)) throw badInput("The Demo account can't be deleted.");
      if (!(await verifyPassword(password, user.passwordHash))) {
        throw badInput('That password is not right.');
      }

      const memberships = await ctx.db.tripMember.findMany({
        where: { userId },
        include: { trip: { select: { id: true, name: true } } },
        orderBy: { joinedAt: 'asc' },
      });
      // Same rule as leaving a trip: an open balance would vanish from everyone else's view.
      for (const m of memberships) {
        const balance = (await ctx.loaders.ledgerByTrip.load(m.tripId)).balances.get(userId) ?? 0;
        if (balance !== 0) {
          throw badInput(`Settle up in ${m.trip.name} before deleting your account.`);
        }
      }

      const others = await ctx.db.tripMember.findMany({
        where: { tripId: { in: memberships.map((m) => m.tripId) }, userId: { not: userId } },
        orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      });
      const solo = memberships.filter((m) => !others.some((o) => o.tripId === m.tripId));
      const shared = memberships.filter((m) => others.some((o) => o.tripId === m.tripId));
      const files = await ctx.db.attachment.findMany({
        where: { tripId: { in: solo.map((m) => m.tripId) } },
        select: { storageKey: true },
      });

      await ctx.db.$transaction(async (tx) => {
        await tx.trip.deleteMany({ where: { id: { in: solo.map((m) => m.tripId) } } });
        for (const m of shared) {
          if (m.role === 'OWNER') {
            const next = others.find((o) => o.tripId === m.tripId)!;
            await tx.tripMember.update({
              where: { tripId_userId: { tripId: m.tripId, userId: next.userId } },
              data: { role: 'OWNER' },
            });
          }
        }
        await tx.tripMember.deleteMany({ where: { userId } });
        await tx.vote.deleteMany({ where: { userId } });
        await tx.reminderPreference.deleteMany({ where: { userId } });
        await tx.reminderLog.deleteMany({ where: { userId } });
        await tx.apiToken.deleteMany({ where: { userId } });
        await tx.assistantUsage.deleteMany({ where: { userId } });
        await tx.user.update({
          where: { id: userId },
          data: {
            name: DELETED_NAME,
            email: `deleted-${userId}@deleted.invalid`,
            // Nobody knows this password, and the timestamp ends every session (ADR 0001).
            passwordHash: await hashPassword(randomBytes(32).toString('hex')),
            passwordChangedAt: new Date(),
          },
        });
      });

      await Promise.all(
        files.map((f) =>
          ctx.storage
            .delete(f.storageKey)
            .catch((err) => console.warn('Could not delete stored file', f.storageKey, err)),
        ),
      );
      for (const m of shared) {
        await publishTripEvent(m.tripId, 'MEMBER_CHANGED', { actorId: userId });
      }
      ctx.res?.clearCookie(AUTH_COOKIE, { path: '/' });
      return true;
    },
  },
};
