import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { messagesFor } from './i18n/messages';

/** User-facing message from any Apollo error. */
export function messageFromError(error: unknown, fallback = messagesFor().common.somethingWrong) {
  if (CombinedGraphQLErrors.is(error)) return error.errors[0]?.message ?? fallback;
  // The browser's own words for a lost connection ("Failed to fetch") help nobody.
  if (error instanceof TypeError) return fallback;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** The API's error code (extensions.code), e.g. 'ACCOUNT_NOT_FOUND', or null. */
export function codeFromError(error: unknown): string | null {
  if (!CombinedGraphQLErrors.is(error)) return null;
  const code = error.errors[0]?.extensions?.code;
  return typeof code === 'string' ? code : null;
}
