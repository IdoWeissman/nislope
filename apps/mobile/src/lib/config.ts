import { Platform } from 'react-native';

const PRODUCTION = 'https://tripwise-v289.onrender.com';

/**
 * The API the app talks to. Builds set EXPO_PUBLIC_API_URL (eas.json); the web preview falls back
 * to its own origin so a local proxy can serve the bundle and the API together.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : PRODUCTION)
).replace(/\/$/, '');

export const GRAPHQL_URL = `${API_URL}/graphql`;
export const WS_URL = GRAPHQL_URL.replace(/^http/, 'ws');
