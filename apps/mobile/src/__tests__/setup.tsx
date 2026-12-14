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
    canGoBack: () => true,
  },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'trip-1' }),
  useFocusEffect: jest.fn(),
  Link: ({ children }: { children: unknown }) => children,
}));

jest.mock('../lib/auth', () => {
  const auth = { status: 'signedIn', signIn: jest.fn(), signOut: jest.fn() };
  return { useAuth: () => auth };
});

// The map needs its native module; the screen tests never show the map view.
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof ReactNative>('react-native');
  const Stub = (props: object) => <View {...props} />;
  return { __esModule: true, default: Stub, Marker: Stub, Polyline: Stub };
});
