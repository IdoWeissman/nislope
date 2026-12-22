import { describe, expect, test } from '@jest/globals';
import type { MockLink } from '@apollo/client/testing';
import { fireEvent, screen } from '@testing-library/react-native';
import CategoriesScreen, {
  RemoveCategoryDocument,
} from '../../app/(app)/trips/[id]/expenses/categories';
import { NewCategoryDocument } from '../components/expenses/CategorySheet';
import { ExpenseForm } from '../components/ExpenseForm';
import { TripCategoriesDocument } from '../lib/tripCategories';
import { failing, renderScreen, trip, tripContext } from './render';

const category = (id: string, name: string) => ({
  __typename: 'TripCategory' as const,
  id,
  name,
  icon: 'GIFT' as const,
  color: 'PLUM' as const,
});
const souvenirs = category('c1', 'Souvenirs');

const listed = (categories: (typeof souvenirs)[]): MockLink.MockedResponse => ({
  request: { query: TripCategoriesDocument, variables: { id: trip.id } },
  result: { data: { __typename: 'Query', trip: { __typename: 'Trip', id: trip.id, categories } } },
});

const viewer = { ...tripContext, canEdit: false, isOwner: false };

describe('Categories', () => {
  test('offers to add the first one when the trip has none', async () => {
    await renderScreen(<CategoriesScreen />, { inTrip: true, mocks: [listed([])] });
    expect(await screen.findByText(/^None yet/)).toBeTruthy();
    expect(screen.getByText('Activities')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('category-new'));
    // Saving without a name says so and keeps the sheet.
    await fireEvent.press(screen.getByTestId('category-save'));
    expect(screen.getByText('Give the category a name.')).toBeTruthy();
  });

  test('says when they could not be loaded, with a retry', async () => {
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      mocks: [failing(TripCategoriesDocument, { id: trip.id }), listed([souvenirs])],
    });
    expect(await screen.findByText("We couldn't load the categories.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Souvenirs')).toBeTruthy();
  });

  test('asks before deleting, saying its expenses move to Other', async () => {
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      mocks: [
        listed([souvenirs]),
        {
          request: { query: RemoveCategoryDocument, variables: { id: 'c1' } },
          result: { data: { deleteTripCategory: true } },
        },
        listed([]),
      ],
    });
    await fireEvent.press(await screen.findByLabelText('Delete Souvenirs'));
    expect(screen.getByText(/Expenses in “Souvenirs” move to Other/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Delete'));
    expect(await screen.findByText(/^None yet/)).toBeTruthy();
  });

  test('viewers see them and change nothing', async () => {
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      context: viewer,
      mocks: [listed([souvenirs])],
    });
    expect(await screen.findByText('Souvenirs')).toBeTruthy();
    expect(screen.queryByLabelText('Edit Souvenirs')).toBeNull();
    expect(screen.queryByTestId('category-new')).toBeNull();
  });
});

describe('The expense form’s category', () => {
  test('a category added from it is chosen', async () => {
    await renderScreen(<ExpenseForm />, {
      inTrip: true,
      mocks: [
        listed([]),
        {
          request: {
            query: NewCategoryDocument,
            variables: {
              input: { tripId: trip.id, name: 'Souvenirs', icon: 'GIFT', color: 'PLUM' },
            },
          },
          result: { data: { addTripCategory: souvenirs } },
        },
        listed([souvenirs]),
      ],
    });
    await fireEvent.press(screen.getByLabelText(/^Category: Food/));
    await fireEvent.press(screen.getByText('New category…'));
    await fireEvent.changeText(screen.getByTestId('category-name'), 'Souvenirs');
    await fireEvent.press(screen.getByRole('radio', { name: 'Gift' }));
    await fireEvent.press(screen.getByTestId('category-save'));
    expect(await screen.findByLabelText(/^Category: Souvenirs/)).toBeTruthy();
  });

  test('a viewer can use the trip’s categories but not add one', async () => {
    await renderScreen(<ExpenseForm />, {
      inTrip: true,
      context: viewer,
      mocks: [listed([souvenirs])],
    });
    await fireEvent.press(await screen.findByLabelText(/^Category: Food/));
    expect(await screen.findByRole('radio', { name: 'Souvenirs' })).toBeTruthy();
    expect(screen.queryByText('New category…')).toBeNull();
  });
});
