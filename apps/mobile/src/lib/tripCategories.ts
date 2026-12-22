import { useQuery } from '@apollo/client/react';
import { graphql } from '../gql';

export const TripCategoriesDocument = graphql(`
  query TripCategories($id: ID!) {
    trip(id: $id) {
      id
      categories {
        id
        name
        icon
        color
        expenseCount
        personalCount
      }
    }
  }
`);

/** The trip's own categories, for the expense form and the Categories screen. */
export function useTripCategories(tripId: string) {
  const { data, loading, error, refetch } = useQuery(TripCategoriesDocument, {
    variables: { id: tripId },
  });
  return { categories: data?.trip?.categories, loading, error, refetch };
}
