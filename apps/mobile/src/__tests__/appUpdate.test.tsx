import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { UpdateBanner } from '../components/UpdateBanner';
import { UpdateRequired } from '../components/UpdateRequired';
import { AppVersionsDocument } from '../lib/appUpdate';
import { networkError, renderScreen } from './render';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.4.0', android: { package: 'app.nislope' } } },
}));

// The closed banner's version, kept in memory instead of the keystore.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
  };
});

// The store link is Google Play only; each test picks its platform (jest-expo defaults to iOS).
const onPlatform = (os: 'android' | 'ios') => jest.replaceProperty(Platform, 'OS', os);
beforeEach(() => {
  onPlatform('android');
});
afterEach(() => {
  jest.restoreAllMocks();
});

const versions = (latest: string | null, minimum: string | null = null) => ({
  request: { query: AppVersionsDocument },
  result: {
    data: { __typename: 'Query', appVersions: { __typename: 'AppVersions', latest, minimum } },
  },
});

describe('Update banner', () => {
  test('offers a newer release and closes', async () => {
    await renderScreen(<UpdateBanner />, { mocks: [versions('0.5.0')] });
    expect(await screen.findByText('A new version of Nislope is out')).toBeTruthy();
    expect(screen.getByText(/Version 0\.5\.0 .*You have 0\.4\.0/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Dismiss the update'));
    await waitFor(() => expect(screen.queryByTestId('update-banner')).toBeNull());
  });

  test('says nothing on iOS, which has no store listing yet', async () => {
    onPlatform('ios');
    await renderScreen(<UpdateBanner />, { mocks: [versions('0.5.0')] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-banner')).toBeNull();
  });

  test('says nothing when this app is the latest', async () => {
    await renderScreen(<UpdateBanner />, { mocks: [versions('0.4.0')] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-banner')).toBeNull();
  });

  test('says nothing when the versions cannot be loaded', async () => {
    await renderScreen(<UpdateBanner />, {
      mocks: [{ request: { query: AppVersionsDocument }, error: networkError }],
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-banner')).toBeNull();
  });
});

describe('Update required', () => {
  test('asks for the update and can check again', async () => {
    const recheck = jest.fn();
    await renderScreen(<UpdateRequired minimum="0.5.0" onRecheck={recheck} checking={false} />);
    expect(screen.getByText('Update Nislope to continue')).toBeTruthy();
    expect(
      screen.getByText(/This version \(0\.4\.0\) no longer works.*0\.5\.0 or later/),
    ).toBeTruthy();
    expect(screen.getByText('Update on Google Play')).toBeTruthy();
    fireEvent.press(screen.getByText('Check again'));
    expect(recheck).toHaveBeenCalled();
  });

  test('on iOS offers only Check again', async () => {
    onPlatform('ios');
    await renderScreen(<UpdateRequired minimum="0.5.0" onRecheck={jest.fn()} checking={false} />);
    expect(screen.getByText(/from your app store/)).toBeTruthy();
    expect(screen.queryByText('Update on Google Play')).toBeNull();
    expect(screen.getByText('Check again')).toBeTruthy();
  });
});
