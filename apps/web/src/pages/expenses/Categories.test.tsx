import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { Select } from '../../components/Select';
import type { TripCategory } from '../../lib/categories';
import { CategoriesDialog } from './Categories';
import { DeleteTripCategoryDocument } from './queries';

const own: TripCategory[] = [
  { id: 'c1', name: 'Diving', icon: 'BEACH', color: 'PLUM', expenseCount: 3 },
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

const show = (mocks: MockLink.MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <CategoriesDialog tripId="t1" categories={own} onClose={vi.fn()} />
    </MockedProvider>,
  );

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
  expect(screen.getByText('3 expenses')).toBeInTheDocument();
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
