import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import AddExpenseScreen from '../../app/(app)/trips/[id]/expenses/add';
import { ChangeExpenseDocument, ExpenseForm, ExpenseRateDocument } from '../components/ExpenseForm';
import { renderScreen, trip, tripContext } from './render';

const rate = (result: { rate: string; date: string } | null) => ({
  request: {
    query: ExpenseRateDocument,
    variables: (v: { currency: string }) => v.currency !== 'EUR',
  },
  result: {
    data: { exchangeRate: result && { __typename: 'ExchangeRate' as const, ...result } },
  },
});

const pickCurrency = async (label: RegExp) => {
  await fireEvent.press(screen.getByLabelText(/^Paid in: EUR/));
  const option = await screen.findByRole('radio', { name: label });
  await fireEvent.press(option);
};

describe('Add expense', () => {
  test('starts in the trip currency with no rate to enter', async () => {
    await renderScreen(<AddExpenseScreen />, { inTrip: true });
    expect(screen.getByText('Amount (EUR)')).toBeTruthy();
    expect(screen.queryByText('Exchange rate')).toBeNull();
  });

  test('a switch row leaves the expense out of the budget', async () => {
    await renderScreen(<AddExpenseScreen />, { inTrip: true });
    const row = screen.getByRole('switch', { name: 'Leave out of budget' });
    expect(row.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(row);
    expect(
      screen.getByRole('switch', { name: 'Leave out of budget' }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });

  test('another currency: prefills the day rate and shows what it counts as', async () => {
    await renderScreen(<AddExpenseScreen />, {
      inTrip: true,
      mocks: [rate({ rate: '0.92', date: '2030-05-01' })],
    });
    await pickCurrency(/^USD/);
    expect(screen.getByText('Amount (USD)')).toBeTruthy();
    expect(await screen.findByDisplayValue('0.92')).toBeTruthy();
    expect(screen.getByText(/Reference rate for/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('expense-amount'), '100');
    expect(screen.getByText(/Counts as €92\.00/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('expense-rate'), '0.95');
    expect(screen.getByText(/Counts as €95\.00/)).toBeTruthy();
  });

  test('no published rate: asks for one', async () => {
    await renderScreen(<AddExpenseScreen />, { inTrip: true, mocks: [rate(null)] });
    await pickCurrency(/^VND/);
    expect(await screen.findByText(/no published rate for VND/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('expense-description'), 'Pho');
    await fireEvent.changeText(screen.getByTestId('expense-amount'), '100000');
    await fireEvent.press(screen.getByText('Save expense'));
    expect(await screen.findByText('Enter a rate like 0.92.')).toBeTruthy();
  });

  test('opens on Shared with Paid by and the split; Personal hides both', async () => {
    await renderScreen(<AddExpenseScreen />, { inTrip: true });
    expect(screen.getByRole('radio', { name: 'Shared', checked: true })).toBeTruthy();
    expect(screen.getByLabelText(/^Paid by/)).toBeTruthy();
    expect(screen.getByText('Split equally, everyone')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Personal' }));
    expect(screen.queryByLabelText(/^Paid by/)).toBeNull();
    expect(screen.queryByText('Split equally, everyone')).toBeNull();
    expect(screen.getByText(/Only you see a personal expense/)).toBeTruthy();
  });

  test('starts on Personal from the Mine tab', async () => {
    await renderScreen(<ExpenseForm startPersonal />, { inTrip: true });
    expect(screen.getByRole('radio', { name: 'Personal', checked: true })).toBeTruthy();
    expect(screen.queryByLabelText(/^Paid by/)).toBeNull();
  });
});

describe('Edit expense · Shared | Personal', () => {
  const noa = {
    __typename: 'TripMember' as const,
    role: 'EDITOR' as const,
    user: { __typename: 'User' as const, id: 'user-2', name: 'Noa', email: 'noa@example.com' },
  };
  const context = { ...tripContext, trip: { ...trip, members: [...trip.members, noa] } };
  const shared = {
    id: 'e1',
    description: 'Dinner',
    category: 'Food',
    amount: '60.00',
    currency: 'EUR',
    exchangeRate: '1',
    splitMethod: 'EQUAL' as const,
    spentAt: '2030-05-02T12:00:00.000Z',
    paidBy: { id: 'user-1' },
    splits: [
      { amount: '30.00', user: { id: 'user-1' } },
      { amount: '30.00', user: { id: 'user-2' } },
    ],
    personal: false,
  };
  const personal = {
    ...shared,
    id: 'e2',
    splitMethod: 'EXACT' as const,
    splits: [{ amount: '60.00', user: { id: 'user-1' } }],
    personal: true,
  };
  const saves = (sent: { input: Record<string, unknown> | null }) => ({
    request: {
      query: ChangeExpenseDocument,
      variables: (v: { input: Record<string, unknown> }) => ((sent.input = v.input), true),
    },
    result: { data: { updateExpense: { __typename: 'Expense' as const, id: 'e1' } } },
  });

  test('is locked for anyone but the payer, the owner included', async () => {
    await renderScreen(<ExpenseForm expense={{ ...shared, paidBy: { id: 'user-2' } }} />, {
      inTrip: true,
      context,
    });
    expect(screen.getByRole('radio', { name: 'Personal' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByText('Only Noa, who paid, can make this personal.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Personal' }));
    expect(screen.getByRole('radio', { name: 'Shared', checked: true })).toBeTruthy();
  });

  test('asks before making a shared expense personal', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    await renderScreen(<ExpenseForm expense={shared} />, {
      inTrip: true,
      context,
      mocks: [saves(sent)],
    });
    await fireEvent.press(screen.getByRole('radio', { name: 'Personal' }));
    await fireEvent.press(screen.getByText('Save changes'));
    expect(screen.getByText('Make this expense personal?')).toBeTruthy();
    expect(sent.input).toBeNull();
    await fireEvent.press(screen.getByText('Make personal'));
    await waitFor(() => expect(sent.input).toMatchObject({ id: 'e1', personal: true }));
    expect(sent.input).not.toHaveProperty('paidById');
  });

  test('reveals Paid by and the split when a personal expense becomes shared', async () => {
    const sent = { input: null as Record<string, unknown> | null };
    await renderScreen(<ExpenseForm expense={personal} />, {
      inTrip: true,
      context,
      mocks: [saves(sent)],
    });
    expect(screen.queryByLabelText(/^Paid by/)).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Shared' }));
    expect(screen.getByLabelText(/^Paid by/)).toBeTruthy();
    expect(screen.getByText('Split equally, everyone')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() =>
      expect(sent.input).toMatchObject({
        id: 'e2',
        personal: false,
        paidById: 'user-1',
        splitMethod: 'EQUAL',
        splits: [{ userId: 'user-1' }, { userId: 'user-2' }],
      }),
    );
  });

  test("locks a viewer's personal expense: sharing needs an editor", async () => {
    await renderScreen(<ExpenseForm expense={personal} />, {
      inTrip: true,
      context: { ...context, canEdit: false, isOwner: false },
    });
    expect(screen.getByRole('radio', { name: 'Shared' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByText('Only editors can share an expense.')).toBeTruthy();
  });
});
