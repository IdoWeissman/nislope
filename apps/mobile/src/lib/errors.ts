import { CombinedGraphQLErrors } from '@apollo/client/errors';

/** The server's own message for a user error (wrong password), otherwise the fallback. */
export function messageFromError(err: unknown, fallback: string): string {
  if (CombinedGraphQLErrors.is(err)) {
    const first = err.errors[0];
    if (first?.extensions?.code === 'BAD_USER_INPUT' && first.message) return first.message;
  }
  return fallback;
}
