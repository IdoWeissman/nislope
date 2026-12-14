import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import PlaceDetailScreen, {
  PlaceDetailViewDocument,
} from '../../app/(app)/trips/[id]/itinerary/place/[placeId]';
import type { PlaceDetailViewQuery } from '../gql/graphql';
import { failing, renderScreen, trip } from './render';

const vars = { tripId: trip.id, id: 'place-1' };

beforeAll(() => {
  const router = jest.requireMock<{ useLocalSearchParams: () => object }>('expo-router');
  router.useLocalSearchParams = () => ({ id: trip.id, placeId: 'place-1', title: 'Pena Palace' });
});

const details = {
  __typename: 'PlaceDetails' as const,
  name: 'Pena Palace',
  address: 'Estrada da Pena, 2710-609 Sintra, Portugal',
  kind: 'Historical landmark',
  rating: 4.6,
  ratingCount: 98214,
  priceLevel: 2,
  openingHours: [
    'Monday: 9:30 AM – 6:30 PM',
    'Tuesday: 9:30 AM – 6:30 PM',
    'Wednesday: 9:30 AM – 6:30 PM',
    'Thursday: 9:30 AM – 6:30 PM',
    'Friday: 9:30 AM – 6:30 PM',
    'Saturday: 9:30 AM – 6:30 PM',
    'Sunday: 9:30 AM – 6:30 PM',
  ],
  openNow: true,
  mapsUrl: 'https://maps.example.test/pena',
  website: 'https://pena.example.test/',
  photoUrl: null as string | null,
  photoAuthors: [] as { __typename: 'PhotoAuthor'; name: string; url: string | null }[],
};

const found = (d: typeof details | null) => ({
  request: { query: PlaceDetailViewDocument, variables: vars },
  result: {
    data: {
      __typename: 'Query',
      place: { __typename: 'Place', id: 'place-1', details: d },
    } satisfies PlaceDetailViewQuery,
  },
});

describe('Place details', () => {
  test('loading: the title it was opened with, over skeletons', async () => {
    await renderScreen(<PlaceDetailScreen />, { inTrip: true, mocks: [found(details)] });
    expect(screen.getByText('Pena Palace')).toBeTruthy();
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(4);
  });

  test('details: rating, hours for today, the week on demand, address and links', async () => {
    await renderScreen(<PlaceDetailScreen />, { inTrip: true, mocks: [found(details)] });
    expect(await screen.findByText('Historical landmark')).toBeTruthy();
    expect(screen.getByLabelText('Rated 4.6 out of 5 by 98,214 people')).toBeTruthy();
    expect(screen.getByText('Moderate')).toBeTruthy();
    expect(screen.getByText('Open now')).toBeTruthy();
    expect(screen.getByText(/Today 9:30 AM – 6:30 PM/)).toBeTruthy();
    expect(screen.queryByText('Sunday: 9:30 AM – 6:30 PM')).toBeNull();
    fireEvent.press(screen.getByText('All opening hours'));
    expect(await screen.findByText('Sunday: 9:30 AM – 6:30 PM')).toBeTruthy();
    expect(screen.getByText('Estrada da Pena, 2710-609 Sintra, Portugal')).toBeTruthy();
    expect(screen.getByText('Open in Google Maps')).toBeTruthy();
    expect(screen.getByText('Website')).toBeTruthy();
    expect(screen.getByText('Details from Google, as of now.')).toBeTruthy();
  });

  test('a photo from Google, with its author credited under it', async () => {
    await renderScreen(<PlaceDetailScreen />, {
      inTrip: true,
      mocks: [
        found({
          ...details,
          photoUrl: 'https://photos.example.test/pena.jpg',
          photoAuthors: [
            { __typename: 'PhotoAuthor', name: 'Ana Silva', url: 'https://example.test/ana' },
          ],
        }),
      ],
    });
    expect(await screen.findByLabelText('Photo of Pena Palace')).toBeTruthy();
    expect(screen.getByText('Photo:')).toBeTruthy();
    expect(screen.getByText('Ana Silva')).toBeTruthy();
  });

  test('details unavailable: says so and offers to try again', async () => {
    await renderScreen(<PlaceDetailScreen />, { inTrip: true, mocks: [found(null)] });
    expect(
      await screen.findByText("We couldn't load this place's details right now."),
    ).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<PlaceDetailScreen />, {
      inTrip: true,
      mocks: [failing(PlaceDetailViewDocument, vars)],
    });
    expect(
      await screen.findByText("We couldn't load this place's details right now."),
    ).toBeTruthy();
  });

  test('a place no longer on the trip: says so', async () => {
    await renderScreen(<PlaceDetailScreen />, {
      inTrip: true,
      mocks: [
        {
          request: { query: PlaceDetailViewDocument, variables: vars },
          result: { data: { __typename: 'Query', place: null } },
        },
      ],
    });
    expect(await screen.findByText(/This place isn't on the trip anymore/)).toBeTruthy();
  });
});
