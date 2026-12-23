import type { Db } from '../db.js';
import { hasTokenPrefix } from './apiTokens.js';
import { AUTH_COOKIE, readSession } from './tokens.js';

/**
 * The signed-in account for a session cookie, or null. Beyond the signature, a session issued
 * before the account's password last changed is rejected — a password reset signs the account out
 * everywhere else (ADR 0001). One indexed lookup by primary key per request.
 */
export async function resolveSession(
  token: string | undefined,
  secret: string,
  db: Db,
): Promise<string | null> {
  const session = readSession(token, secret);
  if (!session) return null;
  const account = await db.user.findUnique({
    where: { id: session.userId },
    select: { passwordChangedAt: true },
  });
  if (!account) return null;
  if (account.passwordChangedAt && session.issuedAtMs < account.passwordChangedAt.getTime()) {
    return null;
  }
  return session.userId;
}

/**
 * A session token sent as `Authorization: Bearer …` (the mobile app). Assistant tokens (`ogdan_pat_…`)
 * are not sessions: they only work on /mcp.
 */
export function sessionBearer(header: string | undefined): string | undefined {
  const token = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')?.[1];
  return token && !hasTokenPrefix(token) ? token : undefined;
}

/** resolveSession for an HTTP request: the web's session cookie, else the mobile app's bearer token. */
export const sessionFromRequest = (
  req: { cookies?: Record<string, unknown>; headers?: { authorization?: string } },
  secret: string,
  db: Db,
) =>
  resolveSession(
    (req.cookies?.[AUTH_COOKIE] as string | undefined) ?? sessionBearer(req.headers?.authorization),
    secret,
    db,
  );
