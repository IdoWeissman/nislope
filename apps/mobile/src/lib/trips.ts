import { graphql } from '../gql';

/** Your trips, also waited on by the update dialog so it never covers a loading list. */
export const TripsDocument = graphql(`
  query Trips {
    trips {
      id
      name
      destination
      startDate
      endDate
      proposalCounts {
        proposed
        scheduled
      }
      members {
        user {
          id
          name
        }
      }
    }
  }
`);
