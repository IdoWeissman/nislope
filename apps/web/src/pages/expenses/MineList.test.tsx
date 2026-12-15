import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NO_FILTER } from '../../lib/expenseFilters';
import { MineList } from './MineList';
import type { ExpenseRow } from './queries';

const me = { id: 'u1', name: 'Ido' };
const noa = { id: 'u2', name: 'Noa' };
const base = {
  category: 'Food',
  currency: 'EUR',
  exchangeRate: '1',
  splitMethod: 'EQUAL',
  spentAt: '2026-12-12T12:00:00.000Z',
  isSettlement: false,
  excludeFromBudget: false,
  splits: [],
} as const;
const dinner = {
  ...base,
  id: 'e1',
  description: 'Dinner',
  amount: '100.00',
  tripAmount: '100.00',
  homeAmount: '397.00',
  viewerShare: '25.00',
  personal: false,
  paidBy: noa,
} as unknown as ExpenseRow;

const renderList = (home: { currency: string; rate: string } | null) =>
  render(
    <MineList
      expenses={[dinner]}
      filter={NO_FILTER}
      onFilter={() => undefined}
      viewerId={me.id}
      currency="EUR"
      home={home}
      avatarIndex={() => 0}
      converted={() => null}
      actions={() => null}
      onAdd={() => undefined}
    />,
  );

describe('MineList', () => {
  it('shows my share of a shared expense in my home currency too', () => {
    renderList({ currency: 'ILS', rate: '3.97' });
    const row = screen.getByRole('listitem');
    expect(within(row).getByText('of €100.00')).toBeInTheDocument();
    expect(within(row).getByText('≈ ₪99.25')).toBeInTheDocument();
  });

  it('shows no home amount without a home currency', () => {
    renderList(null);
    expect(screen.queryByText(/₪/)).toBeNull();
  });
});
