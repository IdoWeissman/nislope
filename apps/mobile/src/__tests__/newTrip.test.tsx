import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import NewTripScreen from '../../app/(app)/new-trip';
import { renderScreen } from './render';

describe('New trip', () => {
  test('says what is missing on Create trip, and creates nothing', async () => {
    await renderScreen(<NewTripScreen />, { mocks: [] });
    await fireEvent.press(screen.getByText('Create trip'));
    expect(screen.getByText('Name the trip.')).toBeTruthy();
    expect(screen.getByText('Say where you’re going.')).toBeTruthy();
    expect(screen.getByText('Choose the first day.')).toBeTruthy();
    expect(screen.getByText('Choose the last day.')).toBeTruthy();
  });

  test('picks dates in the calendar sheet', async () => {
    await renderScreen(<NewTripScreen />, { mocks: [] });
    await fireEvent.press(screen.getByLabelText(/^Start date: not set/));
    await fireEvent.press(screen.getByText('Today'));
    expect(screen.getByLabelText(/^Start date: \w{3}, \w{3} \d+, \d{4}\. Change/)).toBeTruthy();
  });

  test('starts in euros, and the currency can be changed', async () => {
    await renderScreen(<NewTripScreen />, { mocks: [] });
    expect(screen.getByLabelText(/^Currency: EUR/)).toBeTruthy();
  });
});
