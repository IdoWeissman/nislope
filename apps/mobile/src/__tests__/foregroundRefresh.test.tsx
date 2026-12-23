import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { UpdateDialog } from '../components/UpdateDialog';
import { AppVersionsDocument, useRefreshOnForeground } from '../lib/appUpdate';
import { renderScreen } from './render';

const mockCheck = jest.fn(async () => ({ isAvailable: true }));
const mockFetch = jest.fn(async () => ({}));
jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetch(),
}));

function listenToAppState() {
  const handlers: Parameters<typeof AppState.addEventListener>[1][] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    handlers.push(handler);
    return { remove: () => undefined };
  });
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

  test('the update dialog adds no listener of its own', async () => {
    const { handlers } = listenToAppState();
    await renderScreen(<UpdateDialog />, {
      mocks: [
        {
          request: { query: AppVersionsDocument, variables: () => true },
          result: {
            data: {
              appVersions: {
                __typename: 'AppVersions',
                latest: null,
                minimum: null,
                whatsNew: [],
                whatsNewAfter: [],
              },
            },
          },
        },
      ],
    });
    expect(handlers).toHaveLength(0);
  });
});
