import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { filterExpenses, NO_FILTER, type FilterableExpense } from '../../lib/expenseFilters';
import { ExpenseFilters } from './ExpenseFilters';

const me = { id: 'u1', name: 'Ido' };
const noa = { id: 'u2', name: 'Noa' };
const row = (description: string, category: string, paidBy = noa): FilterableExpense => ({
  description,
  category,
  paidBy,
  tripAmount: '20.00',
  viewerShare: '0.00',
  isSettlement: false,
});
const list = [row('Dinner', 'Food'), row('Taxi', 'Transport'), row('Lunch', 'Food', me)];

function Harness() {
  const [filter, setFilter] = useState(NO_FILTER);
  const shown = filterExpenses(list, filter, me.id);
  return (
    <>
      <ExpenseFilters
        expenses={list}
        shown={shown}
        filter={filter}
        onChange={setFilter}
        viewerId={me.id}
        currency="EUR"
      />
      <ul aria-label="Shown">
        {shown.map((e) => (
          <li key={e.description}>{e.description}</li>
        ))}
      </ul>
    </>
  );
}

const shownNames = () =>
  screen.getByRole('list', { name: 'Shown' }).textContent?.match(/[A-Z][a-z]+/g) ?? [];

describe('ExpenseFilters', () => {
  it('searches, filters by category and clears', () => {
    render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Search expenses'), { target: { value: 'tax' } });
    expect(shownNames()).toEqual(['Taxi']);
    expect(screen.getByText('1 of 3 · €20.00')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 expenses shown')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    const food = screen.getByRole('button', { name: /^Food/ });
    expect(food).toHaveAccessibleName('Food, 2 expenses');
    fireEvent.click(food);
    expect(food).toHaveAttribute('aria-pressed', 'true');
    expect(shownNames()).toEqual(['Dinner', 'Lunch']);

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(shownNames()).toEqual(['Dinner', 'Taxi', 'Lunch']);
  });

  it('Escape clears the search', () => {
    render(<Harness />);
    const search = screen.getByLabelText('Search expenses');
    fireEvent.change(search, { target: { value: 'dinner' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search).toHaveValue('');
  });
});
