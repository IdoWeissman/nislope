import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { graphql } from '../gql';
import type { CaptureTripsQuery } from '../gql/graphql';
import type { CaptureContext } from './capture';
import { useCaptureStore } from './captureStore';
import { tidyThisPhone } from './toReviewReminders';

/** What capture needs to place a payment without the network: every trip's dates, zone and role. */
export const CaptureTripsDocument = graphql(`
  query CaptureTrips {
    me {
      id
      homeCurrency
    }
    trips {
      id
      name
      startDate
      endDate
      timeZone
      currency
      myRole
    }
  }
`);

export function captureContextOf(data: CaptureTripsQuery): CaptureContext {
  return {
    homeCurrency: data.me?.homeCurrency ?? null,
    trips: data.trips.map((t) => ({
      id: t.id,
      name: t.name,
      startDate: t.startDate,
      endDate: t.endDate,
      timeZone: t.timeZone,
      currency: t.currency,
      role: t.myRole,
    })),
  };
}

/**
 * Keeps the phone's copy of the trips context fresh while signed in (loaded with the app and
 * whenever trips change in the cache), so a payment captured later can be placed offline, and
 * To review's after-trip reminders follow the trips' dates. Once Nislope has answered, the copy is
 * `refreshed`, and To review drops the payments of trips that are gone.
 */
export function useKeepCaptureContext() {
  const store = useCaptureStore();
  const { data, loading, error } = useQuery(CaptureTripsDocument, {
    fetchPolicy: 'cache-and-network',
  });
  // Answered by Nislope (not only the cache): a trip missing from it was deleted or left.
  const refreshed = !!data && !loading && !error;
  useEffect(() => {
    // New dates or trips move or drop To review's reminders (toReviewReminders.ts).
    if (data)
      void store
        .saveContext({ ...captureContextOf(data), ...(refreshed ? { refreshed } : {}) })
        .then(() => tidyThisPhone(store))
        .catch(() => undefined);
  }, [data, refreshed, store]);
}
