import { z } from 'zod';
import { isDemoAccount } from '../../auth/demo.js';
import { confirmGoogle, linkGoogleWithToken, userForGoogle } from '../../auth/googleAccounts.js';
import { resetLinkAccountId, signResetLink, verifyResetLink } from '../../auth/passwordReset.js';
import { hashPassword, verifyPassword } from '../../auth/passwords.js';
import {
  AUTH_COOKIE,
  sessionCookieOptions,
  signMobileSession,
  signSession,
} from '../../auth/tokens.js';
import type { Context } from '../context.js';
import { badInput, errorWithCode } from '../errors.js';
import { safeNext } from '../../auth/redirect.js';
import { releaseNotes, releaseNotesAfter } from '../../appUpdates/releaseNotes.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import { passwordChangedEmail, resetLinkEmail } from '../../mail/passwordEmails.js';
import { accountLocale } from '../../i18n/locale.js';

const NewPassword = z.string().min(8, 'Password must be at least 8 characters');

const SignUp = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(60),
  password: NewPassword,
});

const spentLink = () =>
  errorWithCode('This link has expired or was already used.', 'INVALID_RESET_LINK');

/** The account a reset link is valid for, or null (expired, used, forged, or the Demo account). */
async function resetLinkAccount(ctx: Context, token: string) {
  const id = resetLinkAccountId(token);
  if (!id) return null;
  const account = await ctx.db.user.findUnique({ where: { id } });
  if (!account || isDemoAccount(account.email)) return null;
  return verifyResetLink(token, account, ctx.env.JWT_SECRET) ? account : null;
}

/** Password sign-in, web and phone alike. Accounts made with Google are told to use Google. */
async function passwordAccount(
  ctx: Context,
  input: { email: string; password: string; googleLinkToken?: string | null },
) {
  const user = await ctx.db.user.findUnique({
    where: { email: input.email.trim().toLowerCase() },
  });
  if (user && !user.passwordHash) {
    throw badInput(
      'This account signs in with Google. Choose Continue with Google, or reset the password to add one.',
    );
  }
  if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
    throw badInput('Email or password is incorrect.');
  }
  // The password proves this is the account's owner: now the Google account may join it.
  if (input.googleLinkToken) await linkGoogleWithToken(ctx, input.googleLinkToken, user.id);
  return user;
}

/** Create account with a password, web and phone alike. */
async function createAccount(
  ctx: Context,
  input: { email: string; name: string; password: string },
) {
  const parsed = SignUp.safeParse(input);
  if (!parsed.success) throw badInput(parsed.error.issues[0]?.message ?? 'Invalid input');
  const { email, name, password } = parsed.data;

  const existing = await ctx.db.user.findUnique({ where: { email } });
  if (existing) throw errorWithCode('An account with this email already exists.', 'ACCOUNT_EXISTS');

  return ctx.db.user.create({
    data: { email, name, passwordHash: await hashPassword(password) },
  });
}

/**
 * Sets the new password from a reset link, web and phone alike. Changing the hash spends the link;
 * the timestamp signs out every older session (ADR 0001).
 */
async function resetFromLink(ctx: Context, token: string, password: string) {
  const parsed = NewPassword.safeParse(password);
  if (!parsed.success) throw badInput(parsed.error.issues[0]?.message ?? 'Invalid password');
  const account = await resetLinkAccount(ctx, token);
  if (!account) throw spentLink();

  // Conditional on the hash the link was checked against, so two simultaneous uses can't both win.
  const changed = await ctx.db.user.updateMany({
    where: { id: account.id, passwordHash: account.passwordHash },
    data: { passwordHash: await hashPassword(parsed.data), passwordChangedAt: new Date() },
  });
  if (changed.count !== 1) throw spentLink();
  const user = await ctx.db.user.findUniqueOrThrow({ where: { id: account.id } });
  // Best effort: the reset already happened, a mail hiccup mustn't undo the sign-in.
  await ctx.mailer
    ?.send(
      passwordChangedEmail(
        user.email,
        `${ctx.env.WEB_ORIGIN}/forgot-password`,
        accountLocale(user.language, ctx.locale),
      ),
    )
    .catch((err: unknown) => console.error('[password reset] notice failed', err));
  return user;
}

function startSession(ctx: Context, userId: string) {
  const token = signSession(userId, ctx.env.JWT_SECRET);
  ctx.res?.cookie(AUTH_COOKIE, token, sessionCookieOptions(ctx.env.NODE_ENV === 'production'));
}

export const authResolvers: Resolvers = {
  Query: {
    me: (_p, _a, ctx) => (ctx.viewerId ? ctx.loaders.userById.load(ctx.viewerId) : null),

    authConfig: (_p, _a, ctx) => ({ googleClientId: ctx.google?.clientId ?? null }),

    appVersions: async (_p, _a, ctx) => ({
      latest: ctx.env.APP_LATEST_VERSION ?? null,
      minimum: ctx.env.APP_MIN_VERSION ?? null,
      whatsNew: ctx.env.APP_LATEST_VERSION
        ? await releaseNotes(ctx.env.RELEASE_NOTES_DIR, ctx.env.APP_LATEST_VERSION, ctx.locale)
        : [],
    }),

    passwordResetPreview: async (_p, { token }, ctx) => {
      const account = await resetLinkAccount(ctx, token);
      return account ? { email: account.email } : null;
    },
  },
  AppVersions: {
    whatsNewAfter: (_p, { version }, ctx) =>
      releaseNotesAfter(ctx.env.RELEASE_NOTES_DIR, version, ctx.locale),
  },

  User: {
    // Only the signed-in account sees its own methods (one small query, never in a list).
    signInMethods: async (u, _a, ctx) => {
      if (u.id !== ctx.viewerId) return [];
      const google = await ctx.db.authIdentity.count({
        where: { userId: u.id, provider: 'GOOGLE' },
      });
      return [
        ...(u.passwordHash ? (['PASSWORD'] as const) : []),
        ...(google ? (['GOOGLE'] as const) : []),
      ];
    },
  },
  Mutation: {
    signUp: async (_p, { input }, ctx) => {
      const user = await createAccount(ctx, input);
      startSession(ctx, user.id);
      return { user };
    },

    signIn: async (_p, { input }, ctx) => {
      const user = await passwordAccount(ctx, input);
      startSession(ctx, user.id);
      return { user };
    },

    createMobileSession: async (_p, { input }, ctx) => {
      const user = await passwordAccount(ctx, input);
      return { token: signMobileSession(user.id, ctx.env.JWT_SECRET), user };
    },

    createMobileAccount: async (_p, { input }, ctx) => {
      const user = await createAccount(ctx, input);
      return { token: signMobileSession(user.id, ctx.env.JWT_SECRET), user };
    },

    signInWithGoogle: async (_p, { input }, ctx) => {
      const found = await userForGoogle(ctx, await confirmGoogle(ctx, input));
      if (found.link) return { link: found.link };
      startSession(ctx, found.user.id);
      return { user: found.user };
    },

    createMobileSessionWithGoogle: async (_p, { input }, ctx) => {
      const found = await userForGoogle(ctx, await confirmGoogle(ctx, input));
      if (found.link) return { link: found.link };
      return { token: signMobileSession(found.user.id, ctx.env.JWT_SECRET), user: found.user };
    },

    // Password reset (GLOSSARY). Unknown emails are named on purpose: sign-up already reveals
    // which emails have accounts, so hiding it here would protect nothing.
    requestPasswordReset: async (_p, { email, next }, ctx) => {
      const address = email.trim().toLowerCase();
      const account = await ctx.db.user.findUnique({ where: { email: address } });
      if (!account) throw errorWithCode('No account found for that email.', 'ACCOUNT_NOT_FOUND');
      // The shared Demo account answers like any other but is never emailed or reset.
      if (isDemoAccount(account.email)) return true;
      if (!ctx.resetLimiter.allows(address)) {
        throw errorWithCode(
          "We've already sent a reset link to this address. Check your inbox and spam folder, or try again in an hour.",
          'RATE_LIMITED',
        );
      }

      // The email rides along so an expired link can still pre-fill "Send a new link"; an in-app
      // `next` (e.g. an invite's join page) brings the person back where they were heading.
      const query = new URLSearchParams({ email: account.email });
      const back = safeNext(next);
      if (back) query.set('next', back);
      const link = `${ctx.env.WEB_ORIGIN}/reset-password/${signResetLink(account, ctx.env.JWT_SECRET)}?${query}`;
      const unavailable = () =>
        errorWithCode(
          "Password reset isn't available right now. Please try again later.",
          'EMAIL_UNAVAILABLE',
        );
      if (!ctx.mailer) {
        if (ctx.env.NODE_ENV === 'production') throw unavailable();
        // Development without SMTP: the link goes to the API log so the flow can still be tried.
        console.info(`[password reset] ${account.email}: ${link}`);
        ctx.resetLimiter.recordSent(address);
        return true;
      }
      try {
        await ctx.mailer.send(
          resetLinkEmail(account.email, link, accountLocale(account.language, ctx.locale)),
        );
      } catch (err) {
        console.error('[password reset] email failed', err);
        throw unavailable();
      }
      // Only an email that actually went out counts toward the hourly limit.
      ctx.resetLimiter.recordSent(address);
      return true;
    },

    resetPassword: async (_p, { token, password }, ctx) => {
      const user = await resetFromLink(ctx, token, password);
      startSession(ctx, user.id);
      return { user };
    },

    // The phone's reset: the same, but signed in with a session token instead of a cookie (a
    // cookie in the phone's own jar would outlive the app's sign-out).
    resetMobilePassword: async (_p, { token, password }, ctx) => {
      const user = await resetFromLink(ctx, token, password);
      return { token: signMobileSession(user.id, ctx.env.JWT_SECRET), user };
    },

    signOut: (_p, _a, ctx) => {
      ctx.res?.clearCookie(AUTH_COOKIE, { path: '/' });
      return true;
    },
  },
};
