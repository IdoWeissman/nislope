import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { CreateTripDialog } from './CreateTripDialog';
import { BudgetDialog } from './expenses/Budget';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

const show = (dialog: (onClose: () => void) => React.ReactNode) => {
  const onClose = vi.fn();
  render(
    <MockedProvider>
      <MemoryRouter>{dialog(onClose)}</MemoryRouter>
    </MockedProvider>,
  );
  return onClose;
};
const newTrip = (onClose: () => void) => <CreateTripDialog onClose={onClose} />;
const budget = (onClose: () => void) => (
  <BudgetDialog tripId="t" currency="EUR" current="2500.00" onClose={onClose} onSaved={vi.fn()} />
);

it.each([
  ['New trip', newTrip, /Trip name/],
  ['Budget', budget, /^Budget/],
])('%s asks before throwing away what was typed', (_, dialog, field) => {
  const onClose = show(dialog);
  fireEvent.change(screen.getByRole('textbox', { name: field }), { target: { value: '3000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it.each([
  ['New trip', newTrip],
  ['Budget', budget],
])('%s closes at once with nothing typed', (_, dialog) => {
  const onClose = show(dialog);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
