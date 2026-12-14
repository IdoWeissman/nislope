import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import AddExpenseScreen from '../../app/(app)/trips/[id]/expenses/add';
import { ExpenseForm, ExpenseRateDocument } from '../components/ExpenseForm';
import { renderScreen } from './render';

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
    expect(screen.getByRole('tab', { name: 'Shared', selected: true })).toBeTruthy();
    expect(screen.getByLabelText(/^Paid by/)).toBeTruthy();
    expect(screen.getByText('Split equally, everyone')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Personal' }));
    expect(screen.queryByLabelText(/^Paid by/)).toBeNull();
    expect(screen.queryByText('Split equally, everyone')).toBeNull();
    expect(screen.getByText(/Only you see a personal expense/)).toBeTruthy();
  });

  test('starts on Personal from the Mine tab', async () => {
    await renderScreen(<ExpenseForm startPersonal />, { inTrip: true });
    expect(screen.getByRole('tab', { name: 'Personal', selected: true })).toBeTruthy();
    expect(screen.queryByLabelText(/^Paid by/)).toBeNull();
  });
});
