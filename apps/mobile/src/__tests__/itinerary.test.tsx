import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, within } from '@testing-library/react-native';
import * as ExpoRouter from 'expo-router';
import { Linking } from 'react-native';
import { AgendaRow, splitCode } from '../components/AgendaRow';
import ItineraryScreen, {
  ItineraryAgendaDocument,
  ItineraryDaysDocument,
  ItineraryIssuesDocument,
  RemovePlanDocument,
} from '../../app/(app)/trips/[id]/itinerary/index';
import { AppPlacesOnDocument } from '../components/itinerary/TripPlaceField';
import type {
  ItineraryAgendaQuery,
  ItineraryDaysQuery,
  ItineraryIssuesQuery,
} from '../gql/graphql';
import { SetJoiningDocument } from '../components/itinerary/WhosJoining';
import { failing, renderScreen, trip, tripContext, tripDatesFit } from './render';

const day = {
  __typename: 'Day' as const,
  id: 'day-1',
  date: '2030-05-01',
  position: 0,
  activities: [],
  stay: null,
  carRental: null,
  bookingEntries: [],
};

const days = {
  request: { query: ItineraryDaysDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        getAround: 'WALK_TRANSIT',
        days: [day],
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
};

// A day between check-in and check-out, and between the car's pick-up and return.
const midTrip = {
  ...days,
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        getAround: 'WALK_TRANSIT' as const,
        days: [
          {
            ...day,
            stay: {
              __typename: 'StayNight' as const,
              night: 3,
              nights: 5,
              isCheckIn: false,
              isCheckOut: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'stay-1',
                title: 'Casa do Largo',
                place: null,
              },
            },
            carRental: {
              __typename: 'CarRentalDay' as const,
              day: 2,
              days: 3,
              isPickUp: false,
              isDropOff: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'car-1',
                title: 'Car rental · Drive Example',
                endLocal: '2030-05-02T14:00',
              },
            },
          },
        ],
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
};

const emptyAgenda = {
  request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: day.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, agenda: [] },
    } satisfies ItineraryAgendaQuery,
  },
};

// Today's sight, at a real place: its row opens the place's details.
const placedAgenda = {
  ...emptyAgenda,
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        agenda: [
          {
            __typename: 'AgendaItem' as const,
            kind: 'BOOKING' as const,
            time: '09:30',
            title: 'Pena Palace',
            subtitle: 'Timed entry · 4 adults',
            booking: {
              __typename: 'Booking' as const,
              id: 'b-1',
              type: 'ATTRACTION' as const,
              location: 'Pena Palace',
              address: null,
              confirmationCode: null,
              endLocal: null,
              segments: [],
              place: {
                __typename: 'Place' as const,
                id: 'place-1',
                googlePlaceId: 'demo_pena_palace',
                lat: 38.7876,
                lng: -9.3906,
              },
            },
            activity: null,
          },
        ],
      },
    } satisfies ItineraryAgendaQuery,
  },
};

// No place search in these tests: What is a plain title.
const placesOff = {
  request: { query: AppPlacesOnDocument },
  result: {
    data: {
      __typename: 'Query' as const,
      maps: { __typename: 'MapsConfig' as const, placesEnabled: false },
    },
  },
};

// A plan with notes, on a day of its own.
const museum = {
  __typename: 'Activity' as const,
  id: 'plan-1',
  title: 'Tile museum',
  description: 'Bring the student cards.',
  link: 'https://museum.example.com/tickets',
  location: 'Rua da Madre de Deus',
  startTime: '11:00',
  partOfDay: null,
  durationMinutes: 90,
  costPerPerson: '0.00',
  createdBy: { __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' },
  joining: [],
  notJoining: [],
  viewerJoining: null,
  place: null,
  booking: null,
};
const planned = [
  {
    ...days,
    result: {
      data: {
        __typename: 'Query',
        trip: {
          __typename: 'Trip',
          id: trip.id,
          getAround: 'WALK_TRANSIT' as const,
          days: [{ ...day, activities: [museum] }],
          unplannedActivities: [],
        },
      } satisfies ItineraryDaysQuery,
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    ...emptyAgenda,
    result: {
      data: {
        __typename: 'Query',
        trip: {
          __typename: 'Trip',
          id: trip.id,
          agenda: [
            {
              __typename: 'AgendaItem' as const,
              kind: 'ACTIVITY' as const,
              time: '11:00',
              title: museum.title,
              subtitle: museum.location,
              booking: null,
              activity: {
                __typename: 'Activity' as const,
                id: museum.id,
                durationMinutes: museum.durationMinutes,
                partOfDay: null,
                place: null,
                booking: null,
              },
            },
          ],
        },
      } satisfies ItineraryAgendaQuery,
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  tripDatesFit,
  placesOff,
];

describe('Itinerary', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit],
    });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty day: invites the first plan', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    expect(screen.getByText('Add a plan')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [failing(ItineraryDaysDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the itinerary.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('error loading the day: says which part failed', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, failing(ItineraryAgendaDocument, { id: trip.id, dayId: day.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load this day's plan.")).toBeTruthy();
  });

  test('a day mid-stay and mid-rental: says which night and which car day', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [midTrip, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByLabelText('Stay: Night 3 of 5 · Casa do Largo')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Rental car: Day 2 of 3 · Car rental · Drive Example · return Thu, May 2',
      ),
    ).toBeTruthy();
  });

  test('a booking row opens the booking, and Place details its place', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, placedAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Place details')).toBeTruthy();
    await fireEvent.press(screen.getByText('Pena Palace'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId: 'b-1' },
    });
    await fireEvent.press(screen.getByText('Place details'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/itinerary/place/[placeId]',
      params: { id: trip.id, placeId: 'place-1', title: 'Pena Palace' },
    });
  });

  test('the day opens as one route in Google Maps, and says what it leaves out', async () => {
    const plan = (id: string, location: string | null, viewerJoining: boolean | null = null) => ({
      ...museum,
      id,
      title: `Plan ${id}`,
      location,
      viewerJoining,
      notJoining:
        viewerJoining === false
          ? [{ __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' }]
          : [],
    });
    const plans = [
      plan('a', 'Alfama'),
      plan('b', 'Belém'),
      plan('c', null),
      plan('d', 'Sintra', false),
    ];
    const mocks = [
      {
        ...days,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              getAround: 'WALK_TRANSIT' as const,
              days: [{ ...day, activities: plans }],
              unplannedActivities: [],
            },
          } satisfies ItineraryDaysQuery,
        },
      },
      {
        ...emptyAgenda,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              agenda: plans.map((p) => ({
                __typename: 'AgendaItem' as const,
                kind: 'ACTIVITY' as const,
                time: '11:00',
                title: p.title,
                subtitle: p.location,
                booking: null,
                activity: {
                  __typename: 'Activity' as const,
                  id: p.id,
                  durationMinutes: 90,
                  partOfDay: null,
                  place: null,
                  booking: null,
                },
              })),
            },
          } satisfies ItineraryAgendaQuery,
        },
      },
      tripDatesFit,
    ];
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    // only a trip with others asks who's joining
    const noa = {
      __typename: 'TripMember' as const,
      role: 'EDITOR' as const,
      user: { __typename: 'User' as const, id: 'user-2', name: 'Noa', email: 'noa@example.com' },
    };
    const context = { ...tripContext, trip: { ...trip, members: [...trip.members, noa] } };
    await renderScreen(<ItineraryScreen />, { inTrip: true, context, mocks });
    await fireEvent.press(
      await screen.findByLabelText(
        "Directions for the day, 2 stops in Google Maps · without 1 that has no place · without 1 you're not joining",
      ),
    );
    expect(openURL).toHaveBeenLastCalledWith(
      'https://www.google.com/maps/dir/?api=1&origin=Alfama&destination=Bel%C3%A9m',
    );
    openURL.mockRestore();
  });

  test('a plan that does not work says why under the day, on its row and when opened', async () => {
    const issue = (message: string, blocking: boolean) => ({
      __typename: 'PlanIssue' as const,
      message,
      activityId: museum.id,
      blocking,
    });
    const issues = {
      request: {
        query: ItineraryIssuesDocument,
        variables: { id: trip.id, dayId: day.id },
      },
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            day: {
              __typename: 'Day',
              id: day.id,
              plan: {
                __typename: 'DayPlan',
                issues: [issue('A long day', false), issue('Closed on Wednesday', true)],
              },
            },
          },
        } satisfies ItineraryIssuesQuery,
      },
    };
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: [...planned, issues] });
    expect(await screen.findByText('Closed on Wednesday')).toBeTruthy();
    // advice waits until the plan is opened
    expect(screen.queryByText('A long day')).toBeNull();
    // under the day it says which plan it is about, and opens it
    await fireEvent.press(screen.getByText(/^Tile museum: Closed on Wednesday/));
    expect(await screen.findByText('A long day')).toBeTruthy();
  });

  test('a plan with no room in its part of the day goes straight to another time', async () => {
    const walk = { ...museum, startTime: null, partOfDay: 'AFTERNOON' as const };
    const mocks = [
      {
        ...days,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              getAround: 'WALK_TRANSIT' as const,
              days: [{ ...day, activities: [walk] }],
              unplannedActivities: [],
            },
          } satisfies ItineraryDaysQuery,
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
      {
        ...emptyAgenda,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              agenda: [
                {
                  __typename: 'AgendaItem' as const,
                  kind: 'ACTIVITY' as const,
                  time: null,
                  title: walk.title,
                  subtitle: walk.location,
                  booking: null,
                  activity: {
                    __typename: 'Activity' as const,
                    id: walk.id,
                    durationMinutes: walk.durationMinutes,
                    partOfDay: walk.partOfDay,
                    place: null,
                    booking: null,
                  },
                },
              ],
            },
          } satisfies ItineraryAgendaQuery,
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
      tripDatesFit,
      placesOff,
      {
        request: { query: ItineraryIssuesDocument, variables: { id: trip.id, dayId: day.id } },
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              day: {
                __typename: 'Day',
                id: day.id,
                plan: {
                  __typename: 'DayPlan',
                  issues: [
                    {
                      __typename: 'PlanIssue' as const,
                      message: 'No room left for it in the afternoon',
                      activityId: walk.id,
                      blocking: true,
                    },
                  ],
                },
              },
            },
          } satisfies ItineraryIssuesQuery,
        },
      },
    ];
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks });
    await fireEvent.press(await screen.findByText(/^Tile museum: No room left/));
    await fireEvent.press(await screen.findByText('Change time'));
    // the time list is already up, over the form
    expect(await screen.findByText('Until midnight')).toBeTruthy();
    expect(screen.getByText('12:00')).toBeTruthy();
  });

  test('a plan opens to its details, and Edit starts from what it has', async () => {
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
    await fireEvent.press(await screen.findByText('Tile museum'));
    expect(await screen.findByText('museum.example.com/tickets')).toBeTruthy();
    expect(screen.getByText('1 h 30 min')).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();

    await fireEvent.press(screen.getByText('Edit'));
    expect((await screen.findByLabelText('Notes')).props.value).toBe('Bring the student cards.');
    await fireEvent.changeText(screen.getByLabelText('What'), 'Tile museum, early');
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(await screen.findByText('Discard what you typed?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep editing'));
    expect(screen.getByLabelText('What').props.value).toBe('Tile museum, early');
  });

  test('Remove takes the plan off and offers Undo', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [
        ...planned,
        {
          request: { query: RemovePlanDocument, variables: { activityId: museum.id } },
          result: { data: { __typename: 'Mutation', removeActivity: true } },
        },
      ],
    });
    await fireEvent.press(await screen.findByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Remove'));
    expect(await screen.findByText('Tile museum removed.')).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
  });

  test("Who's joining: an answer shows at once, and My plans leaves out what the viewer is out of", async () => {
    const user = (id: string, name: string) => ({ __typename: 'User' as const, id, name });
    const maya = user('user-1', 'Maya Cohen');
    const noa = user('user-2', 'Noa');
    const context = {
      ...tripContext,
      trip: {
        ...trip,
        members: [
          ...trip.members,
          {
            __typename: 'TripMember' as const,
            role: 'EDITOR' as const,
            user: { ...noa, email: 'noa@example.com' },
          },
        ],
      },
    };
    const [daysMock, ...rest] = planned;
    const withNoa = {
      ...daysMock!,
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            getAround: 'WALK_TRANSIT' as const,
            days: [{ ...day, activities: [{ ...museum, joining: [noa] }] }],
            unplannedActivities: [],
          },
        } satisfies ItineraryDaysQuery,
      },
    };
    const saysOut = {
      request: { query: SetJoiningDocument, variables: { activityId: museum.id, joining: false } },
      result: {
        data: {
          __typename: 'Mutation' as const,
          setJoining: {
            __typename: 'Activity' as const,
            id: museum.id,
            joining: [noa],
            notJoining: [maya],
            viewerJoining: false,
          },
        },
      },
    };
    const view = await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [withNoa, ...rest, saysOut],
    });
    expect(await screen.findByLabelText(/Tile museum.*You in\?.*Joining: Noa/)).toBeTruthy();
    // the filter is there before anyone says no
    expect(screen.getByText('My plans')).toBeTruthy();

    await fireEvent.press(screen.getByText('Tile museum'));
    expect(await screen.findByText('No answer yet · 1')).toBeTruthy();
    await fireEvent.press(screen.getByText("I'm out"));
    expect(await screen.findByText('Not joining · 1')).toBeTruthy();
    expect(screen.queryByText('No answer yet · 1')).toBeNull();
    // a second press to be sure doesn't lose it
    await fireEvent.press(screen.getByText("I'm out"));
    expect(screen.getByText('Not joining · 1')).toBeTruthy();
    expect(screen.getByText('Clear my answer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));

    expect(await screen.findByText("You're out")).toBeTruthy();
    expect(screen.queryByText('You in?')).toBeNull();
    await fireEvent.press(screen.getByText('My plans'));
    expect(await screen.findByText("1 hidden: you're not joining")).toBeTruthy();
    expect(screen.queryByText('Tile museum')).toBeNull();

    // A ?mine=1 link turns it on, also when the screen is already open.
    await fireEvent.press(screen.getByText('My plans'));
    expect(await screen.findByText('Tile museum')).toBeTruthy();
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockReturnValue({ id: trip.id, mine: '1' });
    await view.rerender(<ItineraryScreen />);
    expect(await screen.findByText("1 hidden: you're not joining")).toBeTruthy();
    linkParams.mockReturnValue({ id: trip.id });
  });

  test('Edit offers the parts of the day above the times', async () => {
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
    await fireEvent.press(await screen.findByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(await screen.findByLabelText(/^Time.*11:00/));
    const choices = screen
      .getAllByRole('radio')
      .map((r) => within(r).getAllByText(/./)[0]!.props.children);
    expect(choices.slice(0, 5)).toEqual(['Any time', 'Morning', 'Afternoon', 'Evening', '00:00']);
    expect(screen.getByText('Until 18:00')).toBeTruthy();
    await fireEvent.press(screen.getByText('Evening'));
    expect(await screen.findByLabelText(/^Time.*Evening/)).toBeTruthy();
  });

  test('Add says what is missing or wrong next to the field', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit, placesOff],
    });
    await fireEvent.press(await screen.findByText('Add a plan'));
    await fireEvent.changeText(await screen.findByLabelText('Cost pp (€)'), 'about 20');
    expect(await screen.findByText('Enter the cost as a number, like 12 or 12.50.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add to itinerary'));
    expect(await screen.findByText('Say what the plan is.')).toBeTruthy();
  });
});

describe('AgendaRow', () => {
  const lunch = { time: '13:00', title: 'Lunch in Sintra village', subtitle: 'Sintra' };

  test('a plan for the part of the day that is on says until when, not Now', async () => {
    const item = { title: 'Ribeira market', activity: { partOfDay: 'AFTERNOON' as const } };
    await renderScreen(<AgendaRow item={item} state="during" />, { inTrip: true });
    expect(screen.getByText('Until 18:00')).toBeTruthy();
    expect(screen.queryByText('Now')).toBeNull();
    expect(screen.getByLabelText(/^Afternoon, Until 18:00, Plan: Ribeira market/)).toBeTruthy();
  });

  test("what's on now without the viewer is one line that still opens", async () => {
    const onOpen = jest.fn();
    await renderScreen(<AgendaRow item={lunch} state="now" out end="15:00" onOpen={onOpen} />, {
      inTrip: true,
    });
    await fireEvent.press(
      await screen.findByText('Now, without you until 15:00: Lunch in Sintra village'),
    );
    expect(onOpen).toHaveBeenCalled();
    expect(screen.queryByText('Sintra')).toBeNull();
    expect(screen.getByLabelText(/Lunch in Sintra village, Sintra\. You're out$/)).toBeTruthy();
  });

  test('a plan for the evening says so in place of a time', async () => {
    const fado = { title: 'Fado night', activity: { partOfDay: 'EVENING' as const } };
    await renderScreen(<AgendaRow item={fado} onOpen={jest.fn()} />, { inTrip: true });
    expect(await screen.findByText('Evening')).toBeTruthy();
    expect(screen.getByLabelText('Evening, Plan: Fado night')).toBeTruthy();
  });

  test('keeps a booking code apart from its place, so it never breaks', () => {
    expect(splitCode('Bairro Alto · ref. FD-20491', 'FD-20491')).toEqual({
      place: 'Bairro Alto',
      code: 'ref. FD-20491',
    });
    expect(splitCode('ref. FD-1', 'FD-1')).toEqual({ place: null, code: 'ref. FD-1' });
    expect(splitCode('TP 1395 · arrives 00:25 local', 'K7Q2ZP').code).toBeNull();
    expect(splitCode('Sintra', null)).toEqual({ place: 'Sintra', code: null });
  });
});
