import { describe, expect, test } from '@jest/globals';
import type { MockLink } from '@apollo/client/testing';
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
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
  expenseCount: 2,
  personalCount: 0,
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

  test('asks before deleting, saying how many expenses move and where to', async () => {
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      mocks: [
        listed([souvenirs]),
        failing(RemoveCategoryDocument, { id: 'c1', moveTo: 'Food' }),
        {
          request: { query: RemoveCategoryDocument, variables: { id: 'c1', moveTo: 'Food' } },
          result: { data: { deleteTripCategory: true } },
        },
        listed([]),
      ],
    });
    expect(await screen.findByText('2 expenses')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Delete category Souvenirs'));
    expect(screen.getByText(/^2 expenses move to Other/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Move its expenses to: Other/));
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    expect(screen.getByText(/^2 expenses move to Food/)).toBeTruthy();
    // A failure is said in the sheet, which stays to try again.
    await fireEvent.press(screen.getByText('Delete'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    await fireEvent.press(screen.getByText('Delete'));
    expect(await screen.findByText(/^None yet/)).toBeTruthy();
    expect(screen.getByText('Souvenirs deleted. 2 expenses moved to Food.')).toBeTruthy();
  });

  test('its count opens the list on it: on Mine when only you can see them', async () => {
    const secret = { ...category('c2', 'Taxis'), personalCount: 2 };
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      mocks: [listed([souvenirs, secret])],
    });
    const opens = (tab: string, name: string) =>
      expect(router.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/expenses',
        params: { id: trip.id, tab, category: name },
      });
    await fireEvent.press(await screen.findByText('2 expenses'));
    opens('group', 'Souvenirs');
    await fireEvent.press(screen.getByText('2 expenses, only yours'));
    opens('mine', 'Taxis');
  });

  test('viewers see them and change nothing', async () => {
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      context: viewer,
      mocks: [listed([souvenirs])],
    });
    expect(await screen.findByText('Souvenirs')).toBeTruthy();
    expect(screen.queryByLabelText('Edit category Souvenirs')).toBeNull();
    expect(screen.queryByTestId('category-new')).toBeNull();
  });
});

describe('New category', () => {
  test('takes the icon its name suggests, and refuses a name that is taken', async () => {
    await renderScreen(<CategoriesScreen />, { inTrip: true, mocks: [listed([souvenirs])] });
    await fireEvent.press(await screen.findByTestId('category-new'));
    const name = screen.getByTestId('category-name');
    await fireEvent.changeText(name, 'Ferry');
    expect(screen.getByRole('radio', { name: 'Sailing boat', checked: true })).toBeTruthy();
    await fireEvent.changeText(name, 'food');
    expect(screen.getByText('“Food” is already on every trip.')).toBeTruthy();
    await fireEvent.changeText(name, 'SOUVENIRS');
    expect(screen.getByText('This trip already has “Souvenirs”.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add category', disabled: true })).toBeTruthy();
    // The hint made room for it.
    expect(screen.queryByText('Everyone on the trip sees this name.')).toBeNull();
  });

  test('says a lost connection above the button, not as a problem with the name', async () => {
    const input = { tripId: trip.id, name: 'Taxi', icon: 'CAR' as const, color: 'CYAN' as const };
    await renderScreen(<CategoriesScreen />, {
      inTrip: true,
      mocks: [listed([souvenirs]), failing(NewCategoryDocument, { input })],
    });
    await fireEvent.press(await screen.findByTestId('category-new'));
    await fireEvent.changeText(screen.getByTestId('category-name'), 'Taxi');
    await fireEvent.press(screen.getByRole('radio', { name: 'Blue-green' }));
    expect(screen.getByText('Looks the same as Transport.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('category-save'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Everyone on the trip sees this name.')).toBeTruthy();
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
    expect(screen.getByText('Souvenirs added.')).toBeTruthy();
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
