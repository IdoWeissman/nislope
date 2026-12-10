import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { TripContext } from '../../lib/trip';
import { AddExpenseDialog } from './AddExpenseDialog';
import { AddExpenseDocument, ExchangeRateDocument } from './queries';

// The native dialog and Radix Select need these, which jsdom lacks.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

const trip = {
  id: 't1',
  currency: 'EUR',
  timeZone: 'Europe/Lisbon',
  members: [
    { role: 'OWNER', joinedAt: '2026-01-01', user: { id: 'u1', name: 'Ido', email: 'i@x.test' } },
    { role: 'EDITOR', joinedAt: '2026-01-02', user: { id: 'u2', name: 'Maya', email: 'm@x.test' } },
  ],
} as unknown as TripContext['trip'];

const context: TripContext = {
  trip,
  viewerId: 'u1',
  memberIndex: new Map([
    ['u1', 0],
    ['u2', 1],
  ]),
  canEdit: true,
  isOwner: true,
};

function renderDialog(mocks: MockLink.MockedResponse[]) {
  const onSaved = vi.fn();
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={context} />}>
            <Route index element={<AddExpenseDialog onClose={() => {}} onSaved={onSaved} />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
  return { onSaved };
}

const pickCurrency = async (code: string) => {
  const trigger = screen.getByRole('combobox', { name: 'Paid in' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(`^${code} ·`) }));
};

describe('AddExpenseDialog', () => {
  it('saves in the trip currency by default, with no rate', async () => {
    let sent: Record<string, unknown> | null = null;
    const { onSaved } = renderDialog([
      {
        request: {
          query: AddExpenseDocument,
          variables: (v: { input: Record<string, unknown> }) => ((sent = v.input), true),
        },
        result: { data: { addExpense: { __typename: 'Expense', id: 'e1' } } },
      },
    ]);
    expect(screen.getByText('Amount (EUR)')).toBeInTheDocument();
    expect(screen.queryByText('Exchange rate')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Lunch' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toMatchObject({ amount: '20.00', currency: 'EUR' });
    expect(sent).not.toHaveProperty('exchangeRate');
  });

  it('prefills the day rate for another currency, shows what it counts as and sends the rate', async () => {
    let sent: Record<string, unknown> | null = null;
    const { onSaved } = renderDialog([
      {
        request: {
          query: ExchangeRateDocument,
          variables: (v: { currency: string; tripId: string }) =>
            v.currency === 'USD' && v.tripId === 't1',
        },
        result: {
          data: {
            exchangeRate: { __typename: 'ExchangeRate', rate: '0.92', date: '2026-12-09' },
          },
        },
      },
      {
        request: {
          query: AddExpenseDocument,
          variables: (v: { input: Record<string, unknown> }) => ((sent = v.input), true),
        },
        result: { data: { addExpense: { __typename: 'Expense', id: 'e2' } } },
      },
    ]);
    await pickCurrency('USD');
    expect(await screen.findByDisplayValue('0.92')).toBeInTheDocument();
    expect(screen.getByText(/Reference rate for/)).toBeInTheDocument();
    expect(screen.getByText('Amount (USD)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '100' } });
    expect(screen.getByText(/Counts as €92\.00/)).toBeInTheDocument();
    // Changing the rate to match a card statement updates the preview and what's sent.
    fireEvent.change(screen.getByDisplayValue('0.92'), { target: { value: '0.95' } });
    expect(screen.getByText(/Counts as €95\.00/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Boat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toMatchObject({ amount: '100.00', currency: 'USD', exchangeRate: '0.95' });
  });

  it('asks for a rate when none is published and blocks saving until one is typed', async () => {
    renderDialog([
      {
        request: {
          query: ExchangeRateDocument,
          variables: () => true,
        },
        result: { data: { exchangeRate: null } },
      },
    ]);
    await pickCurrency('VND');
    expect(await screen.findByText(/no published rate for VND/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '100000' } });
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Pho' } });
    expect(screen.getByRole('button', { name: 'Save expense' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Exchange rate/), {
      target: { value: '0.000036' },
    });
    expect(screen.getByText(/Counts as €3\.60/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save expense' })).toBeEnabled();
  });
});
