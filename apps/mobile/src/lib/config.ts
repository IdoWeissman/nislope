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

/**
 * The web app's address, where invite links open (/join/:token). The API serves the web app, so
 * it's the API's address unless a build sets EXPO_PUBLIC_WEB_URL.
 */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? API_URL).replace(/\/$/, '');

export const GRAPHQL_URL = `${API_URL}/graphql`;
export const WS_URL = GRAPHQL_URL.replace(/^http/, 'ws');
