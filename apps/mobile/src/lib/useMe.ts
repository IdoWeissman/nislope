import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { graphql } from '../gql';
import { useAuth } from './auth';

export const MeDocument = graphql(`
  query Me {
    me {
      id
      name
      email
      signInMethods
    }
  }
`);

/**
 * The signed-in person. A token the server no longer accepts (expired, or the password changed)
 * answers `me: null` — then the phone signs out instead of showing empty screens.
 */
export function useMe() {
  const { signOut } = useAuth();
  const res = useQuery(MeDocument);
  const expired = !!res.data && res.data.me === null;
  useEffect(() => {
    if (expired) void signOut();
  }, [expired, signOut]);
  return res;
}
