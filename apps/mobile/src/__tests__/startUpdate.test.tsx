import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { backgroundWork } from '../lib/backgroundWork';
import { CONFIRM_ACTIONS } from '../lib/confirmations';
import { useStartUpdate } from '../lib/startUpdate';

const TAPPED = 'expo.modules.notifications.actions.DEFAULT';
const idle = {
  isUpdatePending: false,
  isStartupProcedureRunning: false,
  isChecking: false,
  isDownloading: false,
};
const mockReload = jest.fn<() => Promise<void>>();
let mockUpdates = idle;
let mockResponse: { actionIdentifier: string } | null = null;
jest.mock('expo-updates', () => ({
  useUpdates: () => mockUpdates,
  reloadAsync: () => mockReload(),
}));
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  getLastNotificationResponse: () => mockResponse,
}));

function App() {
  return useStartUpdate() ? null : <Text>Your trips</Text>;
}
const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const opened = () => screen.queryByText('Your trips') !== null;

beforeEach(() => {
  jest.useFakeTimers();
  mockUpdates = { ...idle, isUpdatePending: true };
  mockResponse = null;
  mockReload.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('A downloaded update', () => {
  test('starts when the app is opened again after a close that left it running', async () => {
    mockUpdates = idle;
    const first = await render(<App />);
    mockUpdates = { ...idle, isUpdatePending: true }; // downloaded while the app was open
    await first.rerender(<App />);
    await wait(10_000);
    expect(opened()).toBe(true);
    expect(mockReload).not.toHaveBeenCalled();
    await first.unmount(); // swiped away; the JavaScript lives on

    await render(<App />);
    await wait(500);
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(opened()).toBe(false);
  });

  test.each([TAPPED, CONFIRM_ACTIONS.change])(
    'waits when a notification opened the app (%s)',
    async (actionIdentifier) => {
      mockResponse = { actionIdentifier };
      await render(<App />);
      expect(opened()).toBe(true);
      await wait(10_000);
      expect(mockReload).not.toHaveBeenCalled();
    },
  );

  test('waits when the tap is reported just after the first draw', async () => {
    await render(<App />);
    mockResponse = { actionIdentifier: TAPPED };
    await wait(500);
    expect(opened()).toBe(true);
    expect(mockReload).not.toHaveBeenCalled();
  });

  test('starts after a button answered in the background', async () => {
    mockResponse = { actionIdentifier: 'captured-shared' };
    await render(<App />);
    await wait(500);
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('waits while a payment is being filed', async () => {
    let filed = () => {};
    const filing = backgroundWork(() => new Promise<void>((resolve) => (filed = resolve)));
    const first = await render(<App />);
    await wait(500);
    expect(opened()).toBe(true);
    expect(mockReload).not.toHaveBeenCalled();
    filed();
    await filing;
    await first.unmount();

    await render(<App />);
    await wait(500);
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test.each(['isStartupProcedureRunning', 'isChecking', 'isDownloading'] as const)(
    'waits while the restart would have to queue (%s)',
    async (state) => {
      mockUpdates = { ...mockUpdates, [state]: true };
      await render(<App />);
      expect(opened()).toBe(true);
      await wait(10_000);
      expect(mockReload).not.toHaveBeenCalled();
    },
  );

  test('the app opens as it is when the restart is refused or never comes', async () => {
    mockReload.mockRejectedValueOnce(new Error('refused'));
    const first = await render(<App />);
    await wait(500);
    expect(opened()).toBe(true);
    await first.unmount();

    await render(<App />);
    await wait(500);
    expect(opened()).toBe(false);
    await wait(5000);
    expect(opened()).toBe(true);
  });
});
