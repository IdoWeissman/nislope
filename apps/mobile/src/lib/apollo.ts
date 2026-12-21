import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { Kind, OperationTypeNode } from 'graphql';
import { createClient } from 'graphql-ws';
import { getLocale } from '../../../web/src/lib/i18n/locale';
import { GRAPHQL_URL, WS_URL } from './config';
import { logRequestError } from './errors';

/**
 * Apollo for the phone: the session token rides as `Authorization: Bearer` over HTTP and in
 * `connectionParams` over WebSocket (phones have no cookie jar shared with the API). Cache
 * behaviour matches apps/web/src/lib/apollo.ts so screens refresh the same way.
 */
export function createApolloClient(getToken: () => string | null) {
  const auth = new SetContextLink(({ headers }) => {
    const token = getToken();
    // The API answers errors and reminders in the app's language.
    const withLanguage = { ...headers, 'accept-language': getLocale() };
    return {
      headers: token ? { ...withLanguage, authorization: `Bearer ${token}` } : withLanguage,
    };
  });
  // Failed requests go to the Expo terminal in development (never to the screen).
  const logErrors = new ErrorLink(({ error, operation }) => {
    logRequestError(operation.operationName ?? 'request', error);
  });
  const http = new HttpLink({ uri: GRAPHQL_URL });
  const ws = new GraphQLWsLink(
    createClient({
      url: WS_URL,
      lazy: true,
      retryAttempts: Infinity,
      connectionParams: () => {
        const token = getToken();
        return token ? { authorization: `Bearer ${token}` } : {};
      },
    }),
  );
  const link = ApolloLink.split(
    ({ query }) => {
      const def = getMainDefinition(query);
      return (
        def.kind === Kind.OPERATION_DEFINITION && def.operation === OperationTypeNode.SUBSCRIPTION
      );
    },
    ApolloLink.from([logErrors, ws]),
    ApolloLink.from([logErrors, auth, http]),
  );
  return new ApolloClient({
    link,
    cache: new InMemoryCache(),
    defaultOptions: {
      watchQuery: {
        notifyOnNetworkStatusChange: false,
        fetchPolicy: 'cache-and-network',
        nextFetchPolicy: (_current, { reason, initialFetchPolicy }) =>
          reason === 'variables-changed' ? initialFetchPolicy : 'cache-first',
      },
    },
  });
}
