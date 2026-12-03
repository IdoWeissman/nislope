import jwt from 'jsonwebtoken';
import { Prisma, type User } from '../generated/prisma/client.js';
import type { Context } from '../graphql/context.js';
import { badInput, errorWithCode } from '../graphql/errors.js';
import { isDemoAccount } from './demo.js';
import type { GoogleAccount, GoogleCredential } from './google.js';

/** How recent a Google sign-in must be to confirm deleting the account. */
export const FRESH_GOOGLE_MINUTES = 10;

/** Checks what the client got from Google. Throws a coded GraphQL error when it doesn't hold up. */
export async function confirmGoogle(
  ctx: Context,
  credential: GoogleCredential,
): Promise<GoogleAccount> {
  if (!ctx.google) {
    throw errorWithCode("Sign in with Google isn't available right now.", 'GOOGLE_UNAVAILABLE');
  }
  if (!credential.code === !credential.idToken) {
    throw badInput('Send either a Google code or an ID token.');
  }
  let account: GoogleAccount;
  try {
    account = await ctx.google.verify(credential);
  } catch (err) {
    console.warn('[google] sign-in not confirmed:', err instanceof Error ? err.message : err);
    throw errorWithCode(
      "Google couldn't confirm the sign-in. Please try again.",
      'GOOGLE_SIGN_IN_FAILED',
    );
  }
  if (!account.emailVerified) {
    throw errorWithCode(
      'Your Google account’s email address isn’t verified, so it can’t be used to sign in.',
      'GOOGLE_EMAIL_UNVERIFIED',
    );
  }
  return account;
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** How long the person has to enter their password after Google asked them to. */
const LINK_MINUTES = 10;

interface LinkPayload {
  typ: 'google-link';
  /** The Nislope account to link. */
  sub: string;
  /** The Google account (`sub`) and its email. */
  gsub: string;
  email: string;
}

/** A short-lived, signed promise that this Google account may be linked to account `userId`. */
function signLinkToken(ctx: Context, userId: string, google: GoogleAccount, email: string) {
  return jwt.sign(
    { typ: 'google-link', sub: userId, gsub: google.subject, email } satisfies LinkPayload,
    ctx.env.JWT_SECRET,
    { expiresIn: LINK_MINUTES * 60 },
  );
}

/**
 * Links the Google account a link token names to `userId`, after that account's password was
 * checked. Throws when the token is expired, forged or for another account.
 */
export async function linkGoogleWithToken(ctx: Context, token: string, userId: string) {
  let payload: Partial<LinkPayload>;
  try {
    payload = jwt.verify(token, ctx.env.JWT_SECRET) as Partial<LinkPayload>;
  } catch {
    throw badInput('Linking Google took too long. Continue with Google again.');
  }
  if (payload.typ !== 'google-link' || payload.sub !== userId || !payload.gsub || !payload.email) {
    throw badInput('Linking Google took too long. Continue with Google again.');
  }
  try {
    await ctx.db.authIdentity.create({
      data: { provider: 'GOOGLE', subject: payload.gsub, email: payload.email, userId },
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const other = await ctx.db.authIdentity.findUnique({
      where: { provider_subject: { provider: 'GOOGLE', subject: payload.gsub } },
    });
    if (other?.userId !== userId) {
      throw badInput('That Google account is already linked to another Nislope account.');
    }
  }
}

/**
 * Who a Google sign-in is: the account already linked to this Google account; else a new account
 * when nobody has the email. When an account with that email has a password, Google alone is not
 * enough (anyone can sign up with someone else's email): the person must enter that password once,
 * carrying `link.linkToken`, to link Google (#56).
 */
export async function userForGoogle(
  ctx: Context,
  google: GoogleAccount,
  retry = true,
): Promise<
  { user: User; link?: never } | { user?: never; link: { email: string; linkToken: string } }
> {
  const linked = await ctx.db.authIdentity.findUnique({
    where: { provider_subject: { provider: 'GOOGLE', subject: google.subject } },
    include: { user: true },
  });
  if (linked) return { user: linked.user };

  const email = google.email.trim().toLowerCase();
  // The shared Demo account is signed into with its published password only.
  if (isDemoAccount(email)) throw badInput("The Demo account can't use Google sign-in.");
  const identity = { provider: 'GOOGLE' as const, subject: google.subject, email };
  try {
    const existing = await ctx.db.user.findUnique({ where: { email } });
    if (existing?.passwordHash) {
      return { link: { email, linkToken: signLinkToken(ctx, existing.id, google, email) } };
    }
    if (existing) {
      // No password to ask for (its own Google account changed address): Google's word is all
      // there is. Connect on id *and* email so a deletion in between can't receive the link.
      await ctx.db.authIdentity.create({
        data: { ...identity, user: { connect: { id: existing.id, email } } },
      });
      return { user: existing };
    }
    const user = await ctx.db.user.create({
      data: {
        email,
        name: (google.name?.trim() || email.split('@')[0]!).slice(0, 60),
        identities: { create: identity },
      },
    });
    return { user };
  } catch (err) {
    // Two first sign-ins at once: the other request created the link or the account; use it.
    if (retry && isUniqueViolation(err)) return userForGoogle(ctx, google, false);
    throw err;
  }
}
