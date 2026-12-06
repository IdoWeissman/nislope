import { useQuery } from '@apollo/client/react';
import { useCallback } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';
import { graphql } from '../gql';

const AuthConfigDocument = graphql(`
  query AuthConfig {
    authConfig {
      googleClientId
    }
  }
`);

/**
 * Google's native sign-in is in Android builds (development, preview, production). Expo Go, the
 * web preview and iOS (no iOS client yet) don't have it, so Continue with Google is hidden there.
 */
const NATIVE = Platform.OS === 'android' && TurboModuleRegistry.get('RNGoogleSignin') != null;

/**
 * Continue with Google on the phone (rules §2 · 01). The API says which Google web client it
 * trusts (`authConfig.googleClientId`); Google issues the phone's ID token for that client, so
 * the same server check covers the web and the phone. The Android client (package + signing-key
 * SHA-1) must exist in the same Google Cloud project, or Google answers DEVELOPER_ERROR.
 */
export function useGoogleSignIn() {
  const { data, loading, error, refetch } = useQuery(AuthConfigDocument, { skip: !NATIVE });
  const clientId = data?.authConfig.googleClientId ?? null;

  /** Opens Google's account chooser; the ID token, or null when the person closed it. */
  const requestIdToken = useCallback(async (): Promise<string | null> => {
    if (!clientId) return null;
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    GoogleSignin.configure({ webClientId: clientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Forget the last Google account so the chooser opens every time (switching accounts works).
    await GoogleSignin.signOut().catch(() => null);
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    void GoogleSignin.signOut().catch(() => null);
    if (!res.data.idToken) throw new Error('Google returned no ID token');
    return res.data.idToken;
  }, [clientId]);

  return {
    /** This build has Google's native sign-in (Android dev, preview and store builds). */
    native: NATIVE,
    /** Native, and the API has Google sign-in on. */
    enabled: NATIVE && !!clientId,
    loading: NATIVE && loading,
    /** The API couldn't be asked (offline): retry with `refetch`. */
    failed: NATIVE && !!error && !data,
    refetch,
    requestIdToken,
  };
}
