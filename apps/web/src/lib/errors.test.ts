import { CombinedGraphQLErrors, ServerError } from '@apollo/client/errors';
import { expect, it } from 'vitest';
import { messageFromError } from './errors';

it('says a lost connection in the app’s words, never the browser’s', () => {
  const lost = "Couldn't reach Nislope. Check your connection and try again.";
  expect(messageFromError(new TypeError('Failed to fetch'))).toBe(lost);
  expect(messageFromError(new TypeError('Load failed'), "Couldn't save your vote.")).toBe(lost);
});

it('passes on what the API says, and nothing technical', () => {
  expect(messageFromError(new CombinedGraphQLErrors({ errors: [{ message: 'Too long.' }] }))).toBe(
    'Too long.',
  );
  const badGateway = new ServerError('Response not successful: Received status code 502', {
    response: new Response(null, { status: 502 }),
    bodyText: '',
  });
  expect(messageFromError(badGateway, "Couldn't save.")).toBe("Couldn't save.");
});
