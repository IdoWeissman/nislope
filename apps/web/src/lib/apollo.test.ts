import { describe, expect, it } from 'vitest';
import { apolloClient } from './apollo';

describe('Apollo defaults', () => {
  it('refreshes a screen when it opens, so data changed elsewhere is never stale', () => {
    // Regression: with cache-first, the itinerary kept showing old data after a booking was
    // added on the Bookings screen, until a full reload.
    const watch = apolloClient.defaultOptions.watchQuery!;
    expect(watch.fetchPolicy).toBe('cache-and-network');
    expect(watch.notifyOnNetworkStatusChange).toBe(false); // refreshes stay silent (rules §1.8)
    const next = watch.nextFetchPolicy as (
      current: string,
      ctx: { reason: string; initialFetchPolicy: string },
    ) => string;
    expect(
      next('cache-and-network', { reason: 'after-fetch', initialFetchPolicy: 'cache-and-network' }),
    ).toBe('cache-first');
    expect(
      next('cache-first', { reason: 'variables-changed', initialFetchPolicy: 'cache-and-network' }),
    ).toBe('cache-and-network');
  });
});
