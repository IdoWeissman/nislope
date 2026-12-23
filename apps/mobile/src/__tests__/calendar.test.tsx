import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import CalendarScreen, {
  CalendarSettingsDocument,
  UpdateRemindersDocument,
} from '../../app/(app)/trips/[id]/bookings/calendar';
import type { AppCalendarSettingsQuery } from '../gql/graphql';
import { failing, renderScreen, trip } from './render';

type Prefs = NonNullable<AppCalendarSettingsQuery['trip']>['myReminderPreferences'];

const DEFAULTS: Prefs = {
  __typename: 'ReminderPreferences',
  checkIn: true,
  leaveForAirport: true,
  checkOut: true,
  startingSoon: false,
  email: false,
};

const settings = (prefs: Prefs = DEFAULTS) => ({
  request: { query: CalendarSettingsDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        calendarUrl: 'https://ogdan.example/calendar/abc123.ics',
        myReminderPreferences: prefs,
      },
    } satisfies AppCalendarSettingsQuery,
  },
});

const switchFor = (name: string) => screen.getByRole('switch', { name });

describe('Calendar & reminders', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<CalendarScreen />, { inTrip: true, mocks: [settings()] });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('loaded: the webcal link and each reminder with its state', async () => {
    await renderScreen(<CalendarScreen />, { inTrip: true, mocks: [settings()] });
    expect(await screen.findByText('webcal://ogdan.example/calendar/abc123.ics')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Subscribe in Google Calendar' })).toBeTruthy();
    expect(screen.getByText('Reset link')).toBeTruthy();
    expect(switchFor('Online check-in opens').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(switchFor('Starting soon').props.accessibilityState).toMatchObject({ checked: false });
  });

  test('a switch changes at once and saves', async () => {
    let saved: unknown = null;
    await renderScreen(<CalendarScreen />, {
      inTrip: true,
      mocks: [
        settings(),
        {
          request: {
            query: UpdateRemindersDocument,
            variables: { tripId: trip.id, input: { startingSoon: true } },
          },
          result: () => {
            saved = { startingSoon: true };
            return {
              data: {
                __typename: 'Mutation',
                updateReminderPreferences: { ...DEFAULTS, startingSoon: true },
              },
            };
          },
        },
      ],
    });
    await screen.findByText('Reminders for you');
    await fireEvent.press(switchFor('Starting soon'));
    await waitFor(() =>
      expect(switchFor('Starting soon').props.accessibilityState).toMatchObject({ checked: true }),
    );
    await waitFor(() => expect(saved).toEqual({ startingSoon: true }));
  });

  test('email is off limits while every reminder is off', async () => {
    await renderScreen(<CalendarScreen />, {
      inTrip: true,
      mocks: [settings({ ...DEFAULTS, checkIn: false, leaveForAirport: false, checkOut: false })],
    });
    await screen.findByText('Reminders for you');
    expect(switchFor('Also email me').props.accessibilityState).toMatchObject({ disabled: true });
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<CalendarScreen />, {
      inTrip: true,
      mocks: [failing(CalendarSettingsDocument, { id: trip.id })],
    });
    expect(await screen.findByText("We couldn't load your calendar settings.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});
