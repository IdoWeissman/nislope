import { useQuery } from '@apollo/client/react';
import { useCallback } from 'react';
import { graphql } from '../gql';

const AuthConfigDocument = graphql(`
  query AuthConfig {
    authConfig {
      googleClientId
    }
  }
`);

interface CodeResponse {
  code?: string;
  error?: string;
}
interface CodeClient {
  requestCode(): void;
}
interface GoogleIdentity {
  accounts: {
    oauth2: {
      initCodeClient(config: {
        client_id: string;
        scope: string;
        ux_mode: 'popup';
        select_account?: boolean;
        callback: (r: CodeResponse) => void;
        error_callback?: (e: { type: string }) => void;
      }): CodeClient;
    };
  };
}

/** The person closed or dismissed Google's window: not an error to show. */
export class GoogleCancelled extends Error {}

let loading: Promise<GoogleIdentity> | null = null;
/** Set once the script has loaded, so a click can open the popup without waiting. */
let loaded: GoogleIdentity | null = null;

/** Loads Google Identity Services once per page; a failed load lets the next try start over. */
function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const ready = () =>
    (window as unknown as { google?: Partial<GoogleIdentity> }).google?.accounts?.oauth2
      ? (window as unknown as { google: GoogleIdentity }).google
      : null;
  const now = ready();
  if (now) {
    loaded = now;
    return Promise.resolve(now);
  }
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const g = ready();
      loaded = g;
      if (g) resolve(g);
      else reject(new Error('Google sign-in could not be loaded.'));
    };
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Google sign-in could not be loaded. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Continue with Google: `clientId` is null while loading or when Google sign-in is off (hide the
 * button). `requestCode()` opens Google's popup and resolves with a one-time code for the API;
 * it rejects with GoogleCancelled when the person closes the popup. Call `preload()` when the button
 * appears: browsers (Safari above all) block a popup that doesn't open within the click itself.
 */
export function useGoogleSignIn() {
  const { data, loading: configLoading } = useQuery(AuthConfigDocument, {
    fetchPolicy: 'cache-first',
  });
  const clientId = data?.authConfig.googleClientId ?? null;

  const requestCode = useCallback((): Promise<string> => {
    if (!clientId) return Promise.reject(new Error('Google sign-in is not available.'));
    const open = (google: GoogleIdentity) =>
      // The executor runs synchronously: with the script loaded, the popup opens in the click.
      new Promise<string>((resolve, reject) => {
        google.accounts.oauth2
          .initCodeClient({
            client_id: clientId,
            scope: 'openid email profile',
            ux_mode: 'popup',
            // Always ask which account, so a shared computer doesn't pick the wrong one silently.
            select_account: true,
            callback: (r) =>
              r.code
                ? resolve(r.code)
                : reject(
                    r.error === 'access_denied'
                      ? new GoogleCancelled()
                      : new Error('Google sign-in did not finish. Please try again.'),
                  ),
            error_callback: (e) =>
              reject(
                e.type === 'popup_closed'
                  ? new GoogleCancelled()
                  : new Error(
                      e.type === 'popup_failed_to_open'
                        ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.'
                        : 'Google sign-in did not finish. Please try again.',
                    ),
              ),
          })
          .requestCode();
      });
    return loaded ? open(loaded) : loadGoogleIdentity().then(open);
  }, [clientId]);

  /** Starts loading Google's script early, so the popup opens straight from the click. */
  const preload = useCallback(() => {
    if (clientId) loadGoogleIdentity().catch(() => {});
  }, [clientId]);

  return { clientId, loading: configLoading, requestCode, preload };
}
