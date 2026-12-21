import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import SettingsScreen, { SettingsScreenDocument } from '../../app/(app)/settings';
import type { SettingsScreenQuery } from '../gql/graphql';
import { createCaptureStore, memoryKeyValue, type CaptureStore } from '../lib/capturedPayments';
import * as Wallet from '../lib/walletListener';
import { renderScreen } from './render';

// The native listener (modules/wallet-listener): Android's notification access, faked here.
jest.mock('../lib/walletListener', () => ({
  walletCaptureSupported: jest.fn(() => true),
  isAccessGranted: jest.fn(async () => false),
  openAccessSettings: jest.fn(async () => undefined),
}));
const access = jest.mocked(Wallet.isAccessGranted);
const openAccess = jest.mocked(Wallet.openAccessSettings);

const settings = {
  request: { query: SettingsScreenDocument },
  result: {
    data: {
      __typename: 'Query',
      me: {
        __typename: 'User',
        id: 'user-1',
        name: 'Maya Cohen',
        email: 'maya@example.com',
        signInMethods: ['PASSWORD'],
        homeCurrency: 'ILS',
        language: null,
      },
    } satisfies SettingsScreenQuery,
  },
};

const DISCLOSURE =
  "Nislope reads only Google Wallet's payment notifications, keeps them on this phone, and sends nothing until you file one.";

/** Coming back to Nislope (e.g. from Android's notification-access page). */
function listenToAppState() {
  const handlers: Parameters<typeof AppState.addEventListener>[1][] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    handlers.push(handler);
    return { remove: () => undefined };
  });
  return (state: AppStateStatus) => act(() => handlers.forEach((h) => h(state)));
}

async function phone(walletCapture: boolean) {
  const store = createCaptureStore(memoryKeyValue());
  if (walletCapture) await store.saveSettings({ walletCapture });
  return store;
}

async function open(store: CaptureStore) {
  await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
  return screen.findByRole('switch', { name: 'Add payments from Google Wallet' });
}

beforeEach(() => {
  // Settings checks access each time it's focused: here, when it opens.
  jest.mocked(useFocusEffect).mockImplementation((effect) => useEffect(effect, [effect]));
  jest.mocked(Wallet.walletCaptureSupported).mockReturnValue(true);
  access.mockResolvedValue(false);
  openAccess.mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('Settings · Payments (Android)', () => {
  test('comes before the profile and its Save changes, and says its switches apply at once', async () => {
    await open(await phone(false));
    expect(screen.getByText('On this phone only. Changes apply straight away.')).toBeTruthy();
    const headers = screen.getAllByRole('header').map((h) => h.props.children);
    expect(headers.indexOf('Payments')).toBeLessThan(headers.indexOf('Profile'));
    expect(headers.indexOf('Payments')).toBeLessThan(headers.indexOf('Preferences'));
  });

  test('is on when this phone captures and Android grants access', async () => {
    access.mockResolvedValue(true);
    const row = await open(await phone(true));
    await waitFor(() => expect(row).toBeChecked());
    expect(screen.getByText(/wait in To review/)).toBeTruthy();
  });

  test('shows off, with access missing, when Android no longer grants it', async () => {
    const row = await open(await phone(true));
    expect(await screen.findByText(/Notification access is missing/)).toBeTruthy();
    expect(row).not.toBeChecked();
  });

  test('turning it on explains first, then opens Android’s access page', async () => {
    const store = await phone(false);
    const appState = listenToAppState();
    const row = await open(store);
    await fireEvent.press(row);
    expect(await screen.findByText(DISCLOSURE)).toBeTruthy();
    expect(openAccess).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(openAccess).toHaveBeenCalledTimes(1);
    expect(await store.settings()).toMatchObject({ walletCapture: true });

    // Back without granting it: still off, and says why.
    await appState('active');
    expect(await screen.findByText(/Notification access is missing/)).toBeTruthy();
    expect(row).not.toBeChecked();

    // Back after granting it: on.
    access.mockResolvedValue(true);
    await appState('active');
    await waitFor(() => expect(row).toBeChecked());
  });

  test('turns straight on after the explanation when access is already there', async () => {
    const store = await phone(false);
    access.mockResolvedValue(true);
    const row = await open(store);
    await waitFor(() => expect(row).not.toBeChecked());
    await fireEvent.press(row);
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(row).toBeChecked());
    expect(openAccess).not.toHaveBeenCalled();
  });

  test('turning it on also asks to show notifications (the confirmation after paying)', async () => {
    const store = await phone(false);
    access.mockResolvedValue(true);
    const row = await open(store);
    jest.mocked(Notifications.requestPermissionsAsync).mockClear();
    await fireEvent.press(row);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(row).toBeChecked());
  });

  test('“Not now” leaves it off', async () => {
    const store = await phone(false);
    const row = await open(store);
    await fireEvent.press(row);
    await fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByText(DISCLOSURE)).toBeNull();
    expect(openAccess).not.toHaveBeenCalled();
    expect(await store.settings()).toMatchObject({ walletCapture: false });
    expect(row).not.toBeChecked();
  });

  test('turning it off stops capture on this phone', async () => {
    access.mockResolvedValue(true);
    const store = await phone(true);
    const row = await open(store);
    await waitFor(() => expect(row).toBeChecked());
    await fireEvent.press(row);
    await waitFor(() => expect(row).not.toBeChecked());
    expect(await store.settings()).toMatchObject({ walletCapture: false });
  });

  test('says so when the phone can’t read its settings', async () => {
    const store = await phone(false);
    jest.spyOn(store, 'settings').mockRejectedValue(new Error('disk'));
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: store });
    expect(await screen.findByText(/couldn't read this phone's payment settings/i)).toBeTruthy();
  });

  test('is not offered where it can’t work (iPhone, web)', async () => {
    jest.mocked(Wallet.walletCaptureSupported).mockReturnValue(false);
    await renderScreen(<SettingsScreen />, { mocks: [settings], captureStore: await phone(false) });
    expect(await screen.findByText('maya@example.com')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Add payments from Google Wallet' })).toBeNull();
    expect(screen.queryByText('Payments')).toBeNull();
    expect(
      screen.getByText('Your name, your currency, your language and your account.'),
    ).toBeTruthy();
  });

  test('the Settings header names payments where they can be added', async () => {
    await open(await phone(false));
    expect(
      await screen.findByText(
        'Your payments, your name, your currency, your language and your account.',
      ),
    ).toBeTruthy();
  });
});

describe('Settings · Payments · Add payments without asking (auto-confirm)', () => {
  const autoConfirm = () => screen.findByRole('switch', { name: 'Add payments without asking' });

  test('sits under the Google Wallet switch, usable only while that is on', async () => {
    await open(await phone(false));
    const row = await autoConfirm();
    expect(row).toBeDisabled();
    expect(row).not.toBeChecked();
    expect(screen.getByText(/Turn on Add payments from Google Wallet first/)).toBeTruthy();
  });

  test('turns on for this phone, and off again', async () => {
    access.mockResolvedValue(true);
    const store = await phone(true);
    await open(store);
    const row = await autoConfirm();
    await waitFor(() => expect(row).toBeEnabled());
    expect(row).not.toBeChecked();
    // Says what it files as, not "as suggested".
    expect(
      screen.getByText(/as Personal, or as Shared where you chose Shared before/),
    ).toBeTruthy();
    await fireEvent.press(row);
    await waitFor(() => expect(row).toBeChecked());
    expect(await store.settings()).toMatchObject({ walletCapture: true, autoConfirm: true });
    expect(screen.getByText(/added straight away as Personal, or as Shared/)).toBeTruthy();
    await fireEvent.press(row);
    await waitFor(() => expect(row).not.toBeChecked());
    expect(await store.settings()).toMatchObject({ walletCapture: true, autoConfirm: false });
  });

  test('shows off while Google Wallet capture is off, even when it was turned on before', async () => {
    const store = await phone(true);
    await store.saveSettings({ autoConfirm: true });
    await open(store);
    const row = await autoConfirm();
    await waitFor(() => expect(row).toBeDisabled());
    expect(row).not.toBeChecked();
  });
});
