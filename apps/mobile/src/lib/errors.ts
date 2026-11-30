import { CombinedGraphQLErrors, ServerError, ServerParseError } from '@apollo/client/errors';
import { API_URL } from './config';

const OFFLINE = "Couldn't reach Nislope. Check your connection and try again.";

/**
 * Says what actually went wrong: a user error (wrong password) in the server's words, a server
 * that answered with an error, or no connection at all. "Couldn't reach" only when nothing came back.
 */
export function messageFromError(err: unknown, fallback = OFFLINE): string {
  if (CombinedGraphQLErrors.is(err)) {
    const first = err.errors[0];
    if (first?.extensions?.code === 'BAD_USER_INPUT' && first.message) return first.message;
    return 'Nislope had a problem with that request. Please try again in a moment.';
  }
  if (ServerError.is(err)) {
    return `Nislope answered with an error (HTTP ${err.statusCode}). Please try again in a moment.`;
  }
  if (ServerParseError.is(err)) {
    return "Nislope's answer couldn't be read. Is the app pointed at the right server?";
  }
  return fallback;
}

/**
 * Development builds only: the API address and the raw error, so a wrong
 * EXPO_PUBLIC_API_URL or a server-side failure is visible on the phone (and in the Expo terminal).
 */
export function debugDetail(err: unknown): string | null {
  if (!__DEV__) return null;
  console.warn('[nislope] request failed', API_URL, err);
  const detail = CombinedGraphQLErrors.is(err)
    ? err.errors.map((e) => `${String(e.extensions?.code ?? '')} ${e.message}`).join('; ')
    : err instanceof Error
      ? `${err.name}: ${err.message}`
      : String(err);
  return `API ${API_URL} · ${detail}`;
}
