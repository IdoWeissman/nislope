import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { Select } from '../../components/Select';
import { ToastProvider } from '../../components/Toast';
import type { TripCategory } from '../../lib/categories';
import { CategoriesDialog } from './Categories';
import { AddTripCategoryDocument, DeleteTripCategoryDocument } from './queries';

const own: TripCategory[] = [
  { id: 'c1', name: 'Diving', icon: 'BEACH', color: 'PLUM', expenseCount: 3, personalCount: 1 },
  { id: 'c2', name: 'Souvenirs', icon: 'GIFT', color: 'OLIVE', expenseCount: 0 },
];

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  // What Radix Select needs that jsdom doesn't have.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = () => false;
});

const onShow = vi.fn();
const onClose = vi.fn();
const show = (mocks: MockLink.MockedResponse[] = []) => {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <CategoriesDialog tripId="t1" categories={own} onShow={onShow} onClose={onClose} />
        ),
      },
    ],
    { initialEntries: ['/before', '/?categories'], initialIndex: 1 },
  );
  render(
    <MockedProvider mocks={mocks}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </MockedProvider>,
  );
  return router;
};

it('says how many expenses a delete moves and where, and keeps a failure in the dialog', async () => {
  const deleted = vi.fn(() => ({ data: { deleteTripCategory: true } }));
  const request = {
    query: DeleteTripCategoryDocument,
    variables: { id: 'c1', moveTo: 'Souvenirs' },
  };
  show([
    { request, error: new Error('No connection') },
    { request, result: deleted },
  ]);
  expect(screen.getByText('3 expenses, 1 only yours')).toBeInTheDocument();
  expect(screen.getByText('Not used yet')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Delete category Diving'));
  expect(screen.getByText(/^3 expenses move to Other, for everyone/)).toBeInTheDocument();

  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Move its expenses to' }), {
    key: 'Enter',
  });
  expect(screen.queryByRole('option', { name: 'Diving' })).toBeNull();
  fireEvent.keyDown(await screen.findByRole('option', { name: 'Souvenirs' }), { key: 'Enter' });
  expect(await screen.findByText(/^3 expenses move to Souvenirs/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByText(/^3 expenses move to/)).toBeNull());
  expect(deleted).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Diving deleted. 3 expenses moved to Souvenirs.')).toBeInTheDocument();
});

it('shows a category’s expenses from its count', () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: /^Diving 3 expenses.*Show in the list$/ }));
  expect(onShow).toHaveBeenCalledWith(own[0]);
  expect(screen.queryByRole('button', { name: /^Souvenirs/ })).toBeNull();
});

it('closes only New category on Back, and leaves no dead step when it is cancelled', async () => {
  const router = show();
  const form = () => screen.queryByRole('button', { name: 'Add category' });
  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  await waitFor(() => expect(form()).toBeInTheDocument());
  await act(() => router.navigate(-1));
  expect(form()).toBeNull();
  expect(router.state.location.search).toBe('?categories');

  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  await waitFor(() => expect(form()).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(form()).toBeNull());
  expect(onClose).not.toHaveBeenCalled();
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/before');
});

it('stays on Categories when a save ends after New category was already closed', async () => {
  const saved = vi.fn(() => ({
    data: { addTripCategory: { ...own[1]!, __typename: 'TripCategory' as const, id: 'c3' } },
  }));
  const router = show([
    {
      request: { query: AddTripCategoryDocument, variables: (v) => v.input.name === 'Taxi' },
      result: saved,
      delay: 50,
    },
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Name' }), {
    target: { value: 'Taxi' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
  await act(() => router.navigate(-1));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(await screen.findByText('Souvenirs added.')).toBeInTheDocument();
  expect(router.state.location.search).toBe('?categories');
});

it('says when a new one would look like another, and still lets it be added', async () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Name' }), {
    target: { value: 'Taxi' },
  });
  fireEvent.click(screen.getByRole('radio', { name: 'Blue-green' }));
  expect(screen.getByText('Looks the same as Transport.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add category' })).toBeEnabled();
});

it('offers no place to move to when nothing uses it', () => {
  show();
  fireEvent.click(screen.getByLabelText('Delete category Souvenirs'));
  expect(screen.getByText(/^No expenses you can see use it/)).toBeInTheDocument();
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('takes Enter on a menu action for itself, so it can’t press what gets the focus next', async () => {
  const picked = vi.fn();
  render(
    <Select
      aria-label="Category"
      value="Food"
      onValueChange={picked}
      options={[
        { value: 'Food', label: 'Food' },
        { value: 'new', label: 'New category…', action: true },
      ]}
    />,
  );
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
  const action = await screen.findByRole('option', { name: 'New category…' });
  // false: its default, the press on the focused button, was prevented.
  expect(fireEvent.keyDown(action, { key: 'Enter' })).toBe(false);
  expect(picked).toHaveBeenCalledWith('new');
});
