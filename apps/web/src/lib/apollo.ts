import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { Kind, OperationTypeNode } from 'graphql';
import { createClient } from 'graphql-ws';
import { getLocale } from './i18n/locale';

// The API answers errors in the language the page shows (not the browser's own language).
const language = new SetContextLink(({ headers }) => ({
  headers: { ...headers, 'accept-language': getLocale() },
}));
const httpLink = ApolloLink.from([
  language,
  new HttpLink({ uri: '/graphql', credentials: 'include' }),
]);

const wsLink = new GraphQLWsLink(
  createClient({
    url: () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/graphql`,
    lazy: true,
    retryAttempts: Infinity,
  }),
);

const link = ApolloLink.split(
  ({ query }) => {
    const def = getMainDefinition(query);
    return (
      def.kind === Kind.OPERATION_DEFINITION && def.operation === OperationTypeNode.SUBSCRIPTION
    );
  },
  wsLink,
  httpLink,
);

export const apolloClient = new ApolloClient({
  link,
  cache: new InMemoryCache(),
  defaultOptions: {
    // Apollo Client 4 defaults this to true, which flips `loading` back on for every
    // background refetch (live events, refetchQueries) and makes screens flash their
    // skeletons. Refetches should update the UI silently — design rules §1.8.
    //
    // cache-and-network: a screen shows what's cached at once and refreshes itself when it opens.
    // Mutations only refetch the screen you're on ("active" queries), and live events skip your own
    // changes, so a cache-first screen you come back to (the itinerary after adding a booking on
    // Bookings) kept showing old data until a reload. After that first load it reads the cache, so
    // cache updates don't trigger extra requests.
    watchQuery: {
      notifyOnNetworkStatusChange: false,
      fetchPolicy: 'cache-and-network',
      nextFetchPolicy: (_current, { reason, initialFetchPolicy }) =>
        reason === 'variables-changed' ? initialFetchPolicy : 'cache-first',
    },
  },
});
