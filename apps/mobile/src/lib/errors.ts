import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { API_URL } from './config';

/**
 * Error codes whose server message is written for people (wrong password, email taken, no account
 * for a reset, too many reset emails, a spent reset link, …).
 */
const USER_CODES = new Set([
  'BAD_USER_INPUT',
  'ACCOUNT_EXISTS',
  'ACCOUNT_NOT_FOUND',
  'RATE_LIMITED',
  'EMAIL_UNAVAILABLE',
  'INVALID_RESET_LINK',
]);

/**
 * The server's own message for a user error (wrong password, an email that already has an account,
 * or a Google sign-in it couldn't confirm), otherwise the fallback.
 */
export function messageFromError(
  err: unknown,
  fallback = messagesFor().common.unreachable,
): string {
  if (CombinedGraphQLErrors.is(err)) {
    const first = err.errors[0];
    const code = String(first?.extensions?.code ?? '');
    if ((USER_CODES.has(code) || code.startsWith('GOOGLE_')) && first?.message)
      return first.message;
  }
  return fallback;
}

/** The API's error code (extensions.code), e.g. 'ACCOUNT_EXISTS', or null. */
export function codeFromError(err: unknown): string | null {
  if (!CombinedGraphQLErrors.is(err)) return null;
  const code = err.errors[0]?.extensions?.code;
  return typeof code === 'string' ? code : null;
}

/**
 * Development builds only: every failed request is written to the Expo terminal with the API
 * address, the operation and the full error. People using the app only ever see the plain message.
 */
export function logRequestError(operation: string, err: unknown): void {
  if (!__DEV__) return;
  const detail = CombinedGraphQLErrors.is(err)
    ? err.errors.map((e) => `${String(e.extensions?.code ?? 'ERROR')}: ${e.message}`).join('\n')
    : err instanceof Error
      ? `${err.name}: ${err.message}`
      : String(err);
  console.warn(`[nislope] ${operation} failed · API ${API_URL}\n${detail}`);
}
