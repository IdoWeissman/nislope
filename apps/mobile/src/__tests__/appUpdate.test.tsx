import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';
import { UpdateDialog } from '../components/UpdateDialog';
import { UpdateRequired } from '../components/UpdateRequired';
import { AppVersionsDocument } from '../lib/appUpdate';
import { checkPlay, playBuildVar } from '../lib/playUpdates';
import { TripsDocument } from '../lib/trips';
import { networkError, renderScreen } from './render';

const mockAvailableBuild = jest.fn<() => Promise<number | null>>();
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'PlayUpdates' ? { availableBuild: () => mockAvailableBuild() } : null,
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.4.0', android: { package: 'app.nislope' } } },
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
  };
});

const onPlatform = (os: 'android' | 'ios') => jest.replaceProperty(Platform, 'OS', os);
beforeEach(() => {
  onPlatform('android');
  mockAvailableBuild.mockResolvedValue(null);
  playBuildVar(null);
});
afterEach(() => {
  jest.restoreAllMocks();
});

const versions = (
  latest: string | null,
  minimum: string | null = null,
  whatsNew: string[] = [],
  whatsNewAfter: string[] = [],
) => ({
  request: { query: AppVersionsDocument, variables: { current: '0.4.0' } },
  result: {
    data: {
      __typename: 'Query',
      appVersions: { __typename: 'AppVersions', latest, minimum, whatsNew, whatsNewAfter },
    },
  },
});

const trips = (delay = 0) => ({
  request: { query: TripsDocument },
  result: { data: { __typename: 'Query', trips: [] } },
  delay,
});

const CHANGES = [
  'Place details in the app.',
  'Faster start.',
  'Calendar reminders.',
  'Search expenses.',
  'Settings screen.',
];

describe('Update dialog', () => {
  test("offers a newer release with what's new, and Not now closes it", async () => {
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.5.0', null, CHANGES), trips()] });
    expect(await screen.findByText('A new version of Nislope is available')).toBeTruthy();
    expect(screen.getByText('Version 0.5.0 is on Google Play.')).toBeTruthy();
    expect(screen.getByText('Place details in the app.')).toBeTruthy();
    expect(screen.getByText('Calendar reminders.')).toBeTruthy();
    expect(screen.queryByText('Search expenses.')).toBeNull();
    expect(screen.getByText('And 2 more.')).toBeTruthy();
    expect(screen.getByText('You have 0.4.0.')).toBeTruthy();
    fireEvent.press(screen.getByText('Not now'));
    await waitFor(() => expect(screen.queryByTestId('update-dialog')).toBeNull());
  });

  test('leaves out the list when the release has no notes', async () => {
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.6.0'), trips()] });
    expect(await screen.findByText('Version 0.6.0 is on Google Play.')).toBeTruthy();
    expect(screen.queryByText("What's new")).toBeNull();
  });

  test('waits until your trips have loaded', async () => {
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.7.0'), trips(200)] });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('update-dialog')).toBeNull();
    expect(await screen.findByTestId('update-dialog')).toBeTruthy();
  });

  test('Update opens Google Play and closes the dialog until the next launch', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.8.0'), trips()] });
    fireEvent.press(await screen.findByText('Update'));
    await waitFor(() => expect(screen.queryByTestId('update-dialog')).toBeNull());
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/apps/details?id=app.nislope');
  });

  test('says so when Google Play cannot be opened', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no store'));
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.9.0'), trips()] });
    fireEvent.press(await screen.findByText('Update'));
    expect(await screen.findByText(/Couldn.t open Google Play/)).toBeTruthy();
    expect(screen.getByTestId('update-dialog')).toBeTruthy();
  });

  test('says nothing on iOS, which has no store listing yet', async () => {
    onPlatform('ios');
    await renderScreen(<UpdateDialog />, { mocks: [versions('1.0.0'), trips()] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-dialog')).toBeNull();
  });

  test('says nothing when this app is the latest', async () => {
    await renderScreen(<UpdateDialog />, { mocks: [versions('0.4.0'), trips()] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-dialog')).toBeNull();
  });

  test('says nothing when the versions cannot be loaded', async () => {
    await renderScreen(<UpdateDialog />, {
      mocks: [{ ...versions(null), result: undefined, error: networkError }, trips()],
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('update-dialog')).toBeNull();
  });
});

describe('Update from Google Play', () => {
  test('offers what Play has when the server announces nothing', async () => {
    mockAvailableBuild.mockResolvedValue(21);
    await renderScreen(<UpdateDialog />, {
      mocks: [versions(null, null, [], ['Spending stats.']), trips()],
    });
    expect(await screen.findByText("It's ready on Google Play.")).toBeTruthy();
    expect(screen.getByText('Spending stats.')).toBeTruthy();
    expect(screen.getByText('You have 0.4.0.')).toBeTruthy();
  });

  test('Not now hides that build, and a later one asks again', async () => {
    mockAvailableBuild.mockResolvedValue(22);
    await renderScreen(<UpdateDialog />, { mocks: [versions(null), trips()] });
    fireEvent.press(await screen.findByText('Not now'));
    await waitFor(() => expect(screen.queryByTestId('update-dialog')).toBeNull());
    await act(() => checkPlay());
    expect(screen.queryByTestId('update-dialog')).toBeNull();
    mockAvailableBuild.mockResolvedValue(23);
    await act(() => checkPlay());
    expect(await screen.findByTestId('update-dialog')).toBeTruthy();
  });

  test("still offers the server's release when Play can't answer", async () => {
    mockAvailableBuild.mockRejectedValue(new Error('ERROR_APP_NOT_OWNED'));
    await renderScreen(<UpdateDialog />, { mocks: [versions('1.1.0'), trips()] });
    expect(await screen.findByText('Version 1.1.0 is on Google Play.')).toBeTruthy();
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
