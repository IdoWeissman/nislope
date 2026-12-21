import type { ApolloServerPlugin } from '@apollo/server';
import type { Context } from '../graphql/context.js';
import { translateError } from './errors.js';

/** Codes whose message is written for people; the rest (internal errors) stay as they are. */
const PEOPLE_FACING = (code: unknown) => code !== 'INTERNAL_SERVER_ERROR';

/** Sends person-facing GraphQL error messages in the request's language (Accept-Language). */
export function translateErrors(): ApolloServerPlugin<Context> {
  return {
    async requestDidStart() {
      return {
        async willSendResponse({ contextValue, response }) {
          if (contextValue.locale === 'en' || response.body.kind !== 'single') return;
          const errors = response.body.singleResult.errors;
          if (!errors) return;
          response.body.singleResult.errors = errors.map((e) =>
            PEOPLE_FACING(e.extensions?.code)
              ? { ...e, message: translateError(e.message, contextValue.locale) }
              : e,
          );
        },
      };
    },
  };
}
