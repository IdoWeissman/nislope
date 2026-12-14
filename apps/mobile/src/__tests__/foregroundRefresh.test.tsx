import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { UpdateBanner } from '../components/UpdateBanner';
import { AppVersionsDocument, useRefreshOnForeground } from '../lib/appUpdate';
import { renderScreen } from './render';

const mockCheck = jest.fn(async () => ({ isAvailable: true }));
const mockFetch = jest.fn(async () => ({}));
jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetch(),
}));

/** Captures the app's foreground listeners so the test can switch the app in and out. */
function listenToAppState() {
  const handlers: ((s: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    handlers.push(handler as (s: AppStateStatus) => void);
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  /** Every listener hears the app move to `state`. */
  const switchTo = (state: AppStateStatus) => handlers.forEach((h) => h(state));
  return { handlers, switchTo };
}

function Root({ recheck }: { recheck: () => void }) {
  useRefreshOnForeground(recheck);
  return null;
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Coming back to the app', () => {
  test('asks the server for its versions again each time', async () => {
    const { handlers, switchTo } = listenToAppState();
    const recheck = jest.fn();
    await render(<Root recheck={recheck} />);
    expect(handlers).toHaveLength(1);
    switchTo('background');
    expect(recheck).not.toHaveBeenCalled();
    switchTo('active');
    switchTo('active');
    expect(recheck).toHaveBeenCalledTimes(2);
  });

  test('looks for an over-the-air update only after 30 minutes, and only downloads it', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    const { switchTo } = listenToAppState();
    await render(<Root recheck={jest.fn()} />);
    switchTo('active');
    expect(mockCheck).not.toHaveBeenCalled();
    jest.setSystemTime(Date.now() + 31 * 60 * 1000);
    switchTo('active');
    await Promise.resolve();
    await Promise.resolve();
    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('the update banner adds no listener of its own', async () => {
    const { handlers } = listenToAppState();
    await renderScreen(<UpdateBanner />, {
      mocks: [
        {
          request: { query: AppVersionsDocument },
          result: {
            data: { appVersions: { __typename: 'AppVersions', latest: null, minimum: null } },
          },
        },
      ],
    });
    expect(handlers).toHaveLength(0);
  });
});
