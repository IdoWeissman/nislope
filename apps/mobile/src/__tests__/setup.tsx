import { jest } from '@jest/globals';
import type * as ReactNative from 'react-native';
/**
 * Shared mocks for the screen tests: navigation and the signed-in session are stubbed so a screen
 * can render on its own, with its data coming from the mocked GraphQL responses in each test.
 */

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
    canGoBack: () => true,
  },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: jest.fn(() => ({ id: 'trip-1' })),
  useFocusEffect: jest.fn(),
  Link: ({ children }: { children: unknown }) => children,
}));

jest.mock('../lib/auth', () => {
  const auth = { status: 'signedIn', signIn: jest.fn(), signOut: jest.fn() };
  return { useAuth: () => auth };
});

// The phone's SQLite file: screens get an in-memory store (renderScreen's captureStore).
jest.mock('expo-sqlite/kv-store', () => ({ SQLiteStorage: jest.fn() }));

// The map needs its native module; the screen tests never show the map view.
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof ReactNative>('react-native');
  const Stub = (props: object) => <View {...props} />;
  return { __esModule: true, default: Stub, Marker: Stub, Polyline: Stub };
});

// `react-native` exports its components through lazy getters, so whichever test first renders a
// screen used to require (and, on a cold Jest cache, Babel-transform) ~150 React Native modules
// inside its own 5 s timeout: ~2.5 s locally, past 5 s on a busy CI runner. Loading the ones the
// app uses here, while the file is set up, keeps that one-off cost out of every test's budget.
const RN = jest.requireActual<typeof ReactNative>('react-native');
void [
  RN.AccessibilityInfo,
  RN.ActivityIndicator,
  RN.Animated,
  RN.AppState,
  RN.Easing,
  RN.Image,
  RN.KeyboardAvoidingView,
  RN.Linking,
  RN.Platform,
  RN.Pressable,
  RN.RefreshControl,
  RN.ScrollView,
  RN.Share,
  RN.StyleSheet,
  RN.Text,
  RN.TextInput,
  RN.View,
];

// The phone's notifications (expo-notifications): permission given, nothing shown. Tests read
// what was posted from the mocks' calls, and set `useLastNotificationResponse` to a tap.
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  dismissNotificationAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  useLastNotificationResponse: jest.fn(() => undefined),
  clearLastNotificationResponse: jest.fn(),
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
