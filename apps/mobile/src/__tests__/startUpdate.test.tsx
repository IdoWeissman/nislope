import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useStartUpdate } from '../lib/startUpdate';

const mockReload = jest.fn<() => Promise<void>>();
let mockPending = false;
let mockTapped: object | null = null;
jest.mock('expo-updates', () => ({
  useUpdates: () => ({ isUpdatePending: mockPending }),
  reloadAsync: () => mockReload(),
}));
jest.mock('expo-notifications', () => ({ getLastNotificationResponse: () => mockTapped }));

function App() {
  return useStartUpdate() ? null : <Text>Your trips</Text>;
}

beforeEach(() => {
  mockPending = false;
  mockTapped = null;
  mockReload.mockReset().mockResolvedValue(undefined);
});

describe('A downloaded update', () => {
  test('starts when the app is opened again after a close that left it running', async () => {
    const first = await render(<App />);
    mockPending = true; // downloaded while the app was open
    await first.rerender(<App />);
    expect(screen.getByText('Your trips')).toBeTruthy();
    expect(mockReload).not.toHaveBeenCalled();
    await first.unmount(); // swiped away; the JavaScript lives on

    await render(<App />);
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Your trips')).toBeNull();
  });

  test('waits when a tapped notification opened the app', async () => {
    mockPending = true;
    mockTapped = {};
    await render(<App />);
    expect(mockReload).not.toHaveBeenCalled();
    expect(screen.getByText('Your trips')).toBeTruthy();
  });

  test('the app opens as it is when the restart is refused', async () => {
    mockPending = true;
    mockReload.mockRejectedValue(new Error('refused'));
    await render(<App />);
    expect(await screen.findByText('Your trips')).toBeTruthy();
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('the app opens as it is when the restart never comes', async () => {
    jest.useFakeTimers();
    try {
      mockPending = true;
      await render(<App />);
      expect(screen.queryByText('Your trips')).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(screen.getByText('Your trips')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
