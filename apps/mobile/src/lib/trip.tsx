import { createContext, useContext } from 'react';
import { graphql } from '../gql';
import type { TripShellQuery } from '../gql/graphql';

export const TripShellDocument = graphql(`
  query TripShell($id: ID!) {
    me {
      id
      name
    }
    trip(id: $id) {
      id
      name
      destination
      startDate
      endDate
      currency
      myRole
      timeZone
      proposalCounts {
        proposed
        scheduled
      }
      bookingStats {
        total
        needsDetails
      }
      members {
        role
        user {
          id
          name
          email
        }
      }
    }
  }
`);

export const TripEventsDocument = graphql(`
  subscription TripEvents($tripId: ID!) {
    tripEvents(tripId: $tripId) {
      kind
      actorId
    }
  }
`);

export type TripShell = NonNullable<TripShellQuery['trip']>;

export interface TripContextValue {
  trip: TripShell;
  viewerId: string;
  canEdit: boolean;
  isOwner: boolean;
}

export const TripContext = createContext<TripContextValue | null>(null);

/** The trip every tab is showing (loaded once by the trip layout). */
export function useTrip(): TripContextValue {
  const value = useContext(TripContext);
  if (!value) throw new Error('useTrip needs the trip layout');
  return value;
}
