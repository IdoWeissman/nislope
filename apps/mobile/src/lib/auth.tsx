import { ApolloProvider } from '@apollo/client/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { createApolloClient } from './apollo';
import { loadToken, saveToken } from './session';
import { forgetCaptureOnThisPhone } from './toReviewReminders';

type Auth = {
  /** `loading` until the stored token has been read at launch. */
  status: 'loading' | 'signedIn' | 'signedOut';
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs <AuthProvider>');
  return auth;
}

/**
 * Holds the session token and a matching Apollo client. A new client per token means signing out
 * drops every cached trip and reopens the live-updates socket as the new person.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    void loadToken().then(setToken);
  }, []);

  const signIn = useCallback(async (next: string) => {
    await saveToken(next);
    setToken(next);
  }, []);
  const signOut = useCallback(async () => {
    // Captured payments, the trips they were placed with, their reminders and notifications stay
    // with the person who signed in.
    await forgetCaptureOnThisPhone();
    await saveToken(null);
    setToken(null);
  }, []);

  const client = useMemo(() => createApolloClient(() => token ?? null), [token]);
  useEffect(() => () => void client.stop(), [client]);

  const value = useMemo<Auth>(
    () => ({
      status: token === undefined ? 'loading' : token ? 'signedIn' : 'signedOut',
      signIn,
      signOut,
    }),
    [token, signIn, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      <ApolloProvider client={client}>{children}</ApolloProvider>
    </AuthContext.Provider>
  );
}
