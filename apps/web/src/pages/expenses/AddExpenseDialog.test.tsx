import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { TripContext } from '../../lib/trip';
import { AddExpenseDialog } from './AddExpenseDialog';
import type { EditableExpense } from './editing';
import type { TripCategory } from '../../lib/categories';
import {
  AddExpenseDocument,
  AddTripCategoryDocument,
  ExchangeRateDocument,
  UpdateExpenseDocument,
} from './queries';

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

function renderDialog(
  mocks: MockLink.MockedResponse[],
  expense?: EditableExpense & { id: string },
  {
    startPersonal = false,
    ctx = context,
    categories = [],
  }: { startPersonal?: boolean; ctx?: TripContext; categories?: TripCategory[] } = {},
) {
  const onSaved = vi.fn();
  const ui = (own: TripCategory[]) => (
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={ctx} />}>
            <Route
              index
              element={
                <AddExpenseDialog
                  expense={expense}
                  startPersonal={startPersonal}
                  categories={own}
                  onClose={() => {}}
                  onSaved={onSaved}
                />
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </MockedProvider>
  );
  const { rerender } = render(ui(categories));
  return { onSaved, setCategories: (own: TripCategory[]) => rerender(ui(own)) };
}

const pickCurrency = async (code: string) => {
  const trigger = screen.getByRole('combobox', { name: 'Paid in' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(`^${code} ·`) }));
};

const savesWith = (sent: { input: Record<string, unknown> | null }) => ({
  request: {
    query: AddExpenseDocument,
    variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
  },
  result: { data: { addExpense: { __typename: 'Expense', id: 'e1' } } },
});

describe('AddExpenseDialog · Shared | Personal', () => {
  it('starts on Shared from the Group tab, with Paid by and the split', () => {
    renderDialog([]);
    expect(screen.getByRole('radio', { name: 'Shared' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('combobox', { name: 'Paid by' })).toBeInTheDocument();
    expect(screen.getByText('Split equally, everyone')).toBeInTheDocument();
  });

  it('starts on Personal from the Mine tab, hides Paid by and the split, and saves it personal', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    const { onSaved } = renderDialog([savesWith(sent)], undefined, { startPersonal: true });
    expect(screen.getByRole('radio', { name: 'Personal' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('combobox', { name: 'Paid by' })).not.toBeInTheDocument();
    expect(screen.queryByText('Split equally, everyone')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '7.40' } });
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Nata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent.input).toMatchObject({ tripId: 't1', amount: '7.40', personal: true });
    expect(sent.input).not.toHaveProperty('paidById');
    expect(sent.input).not.toHaveProperty('splits');
  });

  it('switches to Personal and back', () => {
    renderDialog([]);
    fireEvent.click(screen.getByRole('radio', { name: 'Personal' }));
    expect(screen.queryByRole('combobox', { name: 'Paid by' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Shared' }));
    expect(screen.getByRole('combobox', { name: 'Paid by' })).toBeInTheDocument();
  });

  it('hides Leave out of budget on Personal and never sends it on', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    const { onSaved } = renderDialog([savesWith(sent)]);
    fireEvent.click(screen.getByRole('switch', { name: 'Leave out of budget' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Personal' }));
    expect(screen.queryByRole('switch', { name: 'Leave out of budget' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Tiles' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent.input).toMatchObject({ personal: true, excludeFromBudget: false });
  });

  it('only offers Personal to a viewer, who can’t add shared expenses', () => {
    renderDialog([], undefined, { ctx: { ...context, canEdit: false, isOwner: false } });
    expect(screen.queryByRole('radio', { name: 'Shared' })).not.toBeInTheDocument();
    expect(screen.getByText(/Only you see this expense/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Paid by' })).not.toBeInTheDocument();
  });
});

const sharedByMaya: EditableExpense & { id: string } = {
  id: 'e5',
  description: 'Dinner',
  category: 'Food',
  amount: '60.00',
  currency: 'EUR',
  exchangeRate: '1',
  splitMethod: 'EQUAL',
  spentAt: '2026-12-10T12:00:00.000Z',
  paidBy: { id: 'u2' },
  splits: [
    { amount: '30.00', user: { id: 'u1' } },
    { amount: '30.00', user: { id: 'u2' } },
  ],
  personal: false,
};
const sharedByMe = { ...sharedByMaya, paidBy: { id: 'u1' } };
const personalOfMine: EditableExpense & { id: string } = {
  ...sharedByMaya,
  id: 'e6',
  description: 'Taxi',
  amount: '20.00',
  splitMethod: 'EXACT',
  paidBy: { id: 'u1' },
  splits: [{ amount: '20.00', user: { id: 'u1' } }],
  personal: true,
};

const updatesWith = (sent: { input: Record<string, unknown> | null }) => ({
  request: {
    query: UpdateExpenseDocument,
    variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
  },
  result: { data: { updateExpense: { __typename: 'Expense', id: 'e5' } } },
});

describe('AddExpenseDialog · switching an edited expense', () => {
  it('locks Shared | Personal when someone else paid, the owner included', () => {
    renderDialog([], sharedByMaya);
    expect(screen.getByRole('radio', { name: 'Shared' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Personal' })).toBeDisabled();
    expect(screen.getByText('Only Maya, who paid, can make this personal.')).toBeInTheDocument();
  });

  it('asks before making a shared expense personal, then saves it personal', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    const { onSaved } = renderDialog([updatesWith(sent)], sharedByMe);
    fireEvent.click(screen.getByRole('radio', { name: 'Personal' }));
    expect(screen.queryByRole('combobox', { name: 'Paid by' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByRole('heading', { name: 'Make this expense personal?' }),
    ).toBeInTheDocument();
    expect(sent.input).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Make personal' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent.input).toMatchObject({ id: 'e5', personal: true, excludeFromBudget: false });
    expect(sent.input).not.toHaveProperty('paidById');
  });

  it('keeps the expense shared when the confirmation is cancelled', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    const { onSaved } = renderDialog([updatesWith(sent)], sharedByMe);
    fireEvent.click(screen.getByRole('radio', { name: 'Personal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Make this expense personal?' })).toBeNull();
    expect(sent.input).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows Paid by and an everyone-equally split when a personal expense becomes shared', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    const { onSaved } = renderDialog([updatesWith(sent)], personalOfMine);
    expect(screen.getByRole('radio', { name: 'Personal' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('combobox', { name: 'Paid by' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Shared' }));
    expect(screen.getByRole('combobox', { name: 'Paid by' })).toBeInTheDocument();
    expect(screen.getByText('Split equally, everyone')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent.input).toMatchObject({
      id: 'e6',
      personal: false,
      paidById: 'u1',
      splitMethod: 'EQUAL',
      splits: [{ userId: 'u1' }, { userId: 'u2' }],
    });
  });

  it('locks a viewer’s personal expense to Personal: sharing needs an editor', () => {
    renderDialog([], personalOfMine, { ctx: { ...context, canEdit: false, isOwner: false } });
    expect(screen.getByRole('radio', { name: 'Shared' })).toBeDisabled();
    expect(screen.getByText('Only editors can share an expense.')).toBeInTheDocument();
  });
});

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

  it('edits a saved expense from what was entered, keeping its rate', async () => {
    let sent: Record<string, unknown> | null = null;
    const { onSaved } = renderDialog(
      [
        {
          request: {
            query: UpdateExpenseDocument,
            variables: (v: { input: Record<string, unknown> }) => ((sent = v.input), true),
          },
          result: { data: { updateExpense: { __typename: 'Expense', id: 'e9' } } },
        },
      ],
      {
        id: 'e9',
        description: 'Boat',
        category: 'Activities',
        amount: '100.00',
        currency: 'USD',
        exchangeRate: '0.95',
        splitMethod: 'PERCENT',
        spentAt: '2026-12-10T12:00:00.000Z',
        paidBy: { id: 'u2' },
        splits: [
          { amount: '62.50', percent: '62.5', user: { id: 'u1' } },
          // Saved before percentages were kept: worked out from the amount.
          { amount: '37.50', percent: null, user: { id: 'u2' } },
        ],
      },
    );
    expect(screen.getByRole('heading', { name: 'Edit expense' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('100.00')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Boat')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0.95')).toBeInTheDocument();
    expect(screen.getByLabelText(/Percent for Ido/)).toHaveValue('62.5');
    expect(screen.getByLabelText(/Percent for Maya/)).toHaveValue('37.5');
    expect(screen.getByText('Percentages add up to 100%')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('Boat'), { target: { value: 'Boat tour' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toEqual({
      id: 'e9',
      description: 'Boat tour',
      category: 'Activities',
      amount: '100.00',
      paidById: 'u2',
      splitMethod: 'PERCENT',
      splits: [
        { userId: 'u1', value: '62.5' },
        { userId: 'u2', value: '37.5' },
      ],
      spentAt: '2026-12-10T12:00:00.000Z',
      currency: 'USD',
      excludeFromBudget: false,
      exchangeRate: '0.95',
    });
  });

  it('leaves an expense out of the budget with the switch row, and edits it back in', async () => {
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
    const toggle = screen.getByRole('switch', { name: 'Leave out of budget' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '640' } });
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Flights' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toMatchObject({ amount: '640.00', excludeFromBudget: true });
  });

  it('starts an edit with the saved budget choice', () => {
    renderDialog([], {
      id: 'e9',
      description: 'Flights',
      category: 'Transport',
      amount: '640.00',
      currency: 'EUR',
      exchangeRate: '1',
      splitMethod: 'EQUAL',
      spentAt: '2026-12-10T12:00:00.000Z',
      paidBy: { id: 'u2' },
      splits: [
        { amount: '320.00', user: { id: 'u1' } },
        { amount: '320.00', user: { id: 'u2' } },
      ],
      excludeFromBudget: true,
    });
    expect(screen.getByRole('switch', { name: 'Leave out of budget' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});

describe('the category field', () => {
  const diving: TripCategory = { id: 'c1', name: 'Diving', icon: 'BEACH', color: 'CYAN' };
  const openField = () =>
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Category' }), { key: 'Enter' });
  const offered = async () =>
    (await screen.findAllByRole('option')).map((o) => o.textContent?.trim());

  it('offers the usual ones, the trip’s own, then New category', async () => {
    renderDialog([], undefined, { categories: [diving] });
    openField();
    expect(await offered()).toEqual([
      'Food',
      'Stay',
      'Transport',
      'Activities',
      'Diving',
      'Other',
      'New category…',
    ]);
  });

  it('lets a viewer use the trip’s own but not add one', async () => {
    renderDialog([], undefined, { categories: [diving], ctx: { ...context, canEdit: false } });
    openField();
    const names = await offered();
    expect(names).toContain('Diving');
    expect(names).not.toContain('New category…');
  });

  it('follows a category someone renames or deletes while the form is open', () => {
    const { setCategories } = renderDialog(
      [],
      { ...sharedByMaya, category: 'Diving' },
      { categories: [diving] },
    );
    const field = screen.getByRole('combobox', { name: 'Category' });
    expect(field).toHaveTextContent('Diving');
    setCategories([{ ...diving, name: 'Scuba' }]);
    expect(field).toHaveTextContent('Scuba');
    setCategories([]);
    expect(field).toHaveTextContent('Other');
  });

  it('chooses a category as soon as it is added, keeping what was typed', async () => {
    const added = {
      request: {
        query: AddTripCategoryDocument,
        variables: { input: { tripId: 't1', name: 'Souvenirs', icon: 'GIFT', color: 'PLUM' } },
      },
      result: {
        data: {
          addTripCategory: {
            __typename: 'TripCategory',
            id: 'c2',
            name: 'Souvenirs',
            icon: 'GIFT',
            color: 'PLUM',
          },
        },
      },
    } as MockLink.MockedResponse;
    renderDialog([added]);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Tiles' } });
    openField();
    fireEvent.click(await screen.findByRole('option', { name: 'New category…' }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Souvenirs' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Gift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Souvenirs'),
    );
    expect(screen.getByLabelText('Description')).toHaveValue('Tiles');
  });
});
