import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { API_URL } from './config';

/**
 * The server's own message for a user error (wrong password, or a Google sign-in it couldn't
 * confirm), otherwise the fallback.
 */
export function messageFromError(
  err: unknown,
  fallback = "Couldn't reach Nislope. Check your connection and try again.",
): string {
  if (CombinedGraphQLErrors.is(err)) {
    const first = err.errors[0];
    const code = String(first?.extensions?.code ?? '');
    if ((code === 'BAD_USER_INPUT' || code.startsWith('GOOGLE_')) && first?.message)
      return first.message;
  }
  return fallback;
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
