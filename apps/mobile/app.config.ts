import type { ExpoConfig } from 'expo/config';

/**
 * The Nislope phone app. `EXPO_PUBLIC_API_URL` picks the server (defaults to production);
 * during development point it at your machine, e.g. http://10.0.2.2:4000 from the Android emulator.
 */
const config: ExpoConfig = {
  name: 'Nislope',
  slug: 'nislope',
  owner: 'ido2809',
  scheme: 'nislope',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  backgroundColor: '#f2f4f8',
  android: {
    package: 'app.nislope',
    versionCode: 1,
    adaptiveIcon: { backgroundColor: '#0b2a6f' },
  },
  ios: { bundleIdentifier: 'app.nislope', supportsTablet: false },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    ['expo-splash-screen', { backgroundColor: '#0b2a6f' }],
    // The Maps SDK for Android key, restricted to this package. Never committed: set it in
    // apps/mobile/.env.local for local builds and as an EAS environment variable for EAS builds.
    // Expo Go ignores it (it ships its own key), so the map works there without one.
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    // The EAS project @ido2809/nislope (from `eas init`); public, not a secret.
    eas: { projectId: '293ab315-ad67-40bc-98dd-e8333378beb6' },
  },
};

export default config;
