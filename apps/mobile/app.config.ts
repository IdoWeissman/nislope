import type { ExpoConfig } from 'expo/config';
// Expo loads this file in Node, which finds a TypeScript import only by its full name.
import { colors } from './src/theme/tokens.ts';

/**
 * The Ogdan phone app. `EXPO_PUBLIC_API_URL` picks the server (defaults to production);
 * during development point it at your machine, e.g. http://10.0.2.2:4000 from the Android emulator.
 *
 * `APP_VARIANT=development` (set by the development and preview profiles in eas.json) builds
 * "Ogdan Dev" as app.nislope.dev: it installs next to the Play app, and the development Maps
 * key is restricted to that ID only, so it can never work in a production build.
 */
const DEV = process.env.APP_VARIANT === 'development';
/** The emulator build for the CI smoke test (.github/workflows/mobile-e2e.yml). */
const E2E = process.env.E2E === '1';
const APP_ID = DEV ? 'app.nislope.dev' : 'app.nislope';
/**
 * Where invite and reset links point (src/lib/config.ts → WEB_URL; the API's WEB_ORIGIN). Android
 * opens its https /join and /reset-password links in the app once the site vouches for this
 * build's signing key (/.well-known/assetlinks.json, served by the API from
 * apps/api/src/assetLinks.ts). Local http addresses can't be verified: skipped.
 */
const WEB_URL = new URL(
  process.env.EXPO_PUBLIC_WEB_URL ??
    process.env.EXPO_PUBLIC_API_URL ??
    'https://tripwise-v289.onrender.com',
);
const appLinks =
  WEB_URL.protocol === 'https:'
    ? [
        {
          action: 'VIEW',
          autoVerify: true,
          data: ['/join/', '/reset-password/'].map((pathPrefix) => ({
            scheme: 'https',
            host: WEB_URL.hostname,
            pathPrefix,
          })),
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ]
    : [];

const config: ExpoConfig = {
  name: DEV ? 'Ogdan Dev' : 'Ogdan',
  // The name under the icon on a phone set to Hebrew.
  locales: {
    he: {
      android: { app_name: DEV ? 'אוגדן Dev' : 'אוגדן' },
      ios: { CFBundleDisplayName: DEV ? 'אוגדן Dev' : 'אוגדן' },
    },
  },
  // The slug and package below stay Nislope: installed apps and the Expo project depend on them.
  slug: 'nislope',
  owner: 'ido2809',
  // The old scheme still opens the app, for links made before the rename.
  scheme: ['ogdan', 'nislope'],
  version: '0.8.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  backgroundColor: colors.bg,
  // The folder picture. adaptive-icon.png carries extra background around it, so Android can cut
  // any shape. versionCode
  // is left to EAS: the production profile counts it up remotely.
  icon: './assets/icon.png',
  android: {
    package: APP_ID,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
      backgroundColor: colors.sign,
    },
    intentFilters: appLinks,
  },
  ios: { bundleIdentifier: APP_ID, supportsTablet: false },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    // The confirmation right after paying (captured payments): local notifications with buttons
    // that file the payment in the background. No push: nothing is sent from a server.
    ['expo-notifications', { icon: './assets/notification-icon.png', color: colors.sign }],
    [
      'expo-splash-screen',
      { backgroundColor: colors.sign, image: './assets/splash-icon.png', imageWidth: 160 },
    ],
    // Booking import: photos of tickets and confirmations. No video, so no microphone.
    [
      'expo-image-picker',
      {
        cameraPermission: 'Ogdan uses the camera to photograph tickets and confirmations.',
        photosPermission: 'Ogdan reads booking details from the photos and screenshots you pick.',
        microphonePermission: false,
      },
    ],
    // "Share to Ogdan" from other apps (Gmail, Files, Photos): confirmations go to Add booking.
    // Android only for now; iOS needs a share extension (milestone 6).
    [
      'expo-share-intent',
      {
        androidIntentFilters: [
          'text/*',
          'image/*',
          'application/pdf',
          'message/rfc822',
          'application/vnd.ms-outlook',
        ],
        androidMultiIntentFilters: ['image/*', 'application/pdf'],
        disableIOS: true,
      },
    ],
    // The Maps SDK for Android key, restricted to this app ID. Never committed: set it in
    // apps/mobile/.env.local for local builds and as an EAS environment variable for EAS builds
    // (the development key in development/preview only, the production key in production only).
    // Expo Go ignores it (it ships its own key), so the map works there without one.
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }],
    // Continue with Google (Android only for now: iOS needs its own OAuth client and URL scheme).
    // Nothing secret here: the app asks the API which Google client to use, and Google accepts the
    // build only if its package and signing-key SHA-1 are registered as an Android OAuth client in
    // the same Google Cloud project (apps/mobile/README.md → "Sign in with Google").
    '@react-native-google-signin/google-signin',
    // react-native-maps pulls in WorkManager, which opens its Room database at app start by
    // loading the generated WorkDatabase_Impl through reflection. The stricter R8 in AGP 9 strips
    // it from release builds, and the app crashes before the splash. Keep Room's databases.
    [
      'expo-build-properties',
      {
        android: {
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
          ].join('\n'),
          // The CI smoke test (E2E=1) talks to a local API over plain http://10.0.2.2:4000, which
          // release builds otherwise refuse. Store builds never set E2E, so they stay HTTPS-only.
          usesCleartextTraffic: E2E,
        },
      },
    ],
  ],
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    enabled: !E2E,
    url: 'https://u.expo.dev/293ab315-ad67-40bc-98dd-e8333378beb6',
    checkAutomatically: 'ON_LOAD',
    // Launch straight away with what's on the phone; a new update downloads in the background
    // and runs from the next launch.
    fallbackToCacheTimeout: 0,
  },
  experiments: { typedRoutes: true },
  extra: {
    // "Simulate a payment" on Settings (src/lib/devTools.ts): Ogdan Dev and the CI smoke-test
    // build only, never the Play app.
    simulatePayments: DEV || E2E,
    // The CI emulator has no Google Play: its build acts as if Play had a newer one
    // (src/lib/playUpdates.ts), so the smoke test sees the update dialog.
    ...(E2E ? { simulatedPlayBuild: 9999 } : {}),
    // The EAS project @ido2809/nislope (from `eas init`); public, not a secret.
    eas: { projectId: '293ab315-ad67-40bc-98dd-e8333378beb6' },
  },
};

export default config;
