import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BudgetCard } from './Budget';

const status = {
  __typename: 'BudgetStatus' as const,
  total: '2500.00',
  spent: '1000.00',
  remaining: '1500.00',
  daysLeft: 3,
  perDay: '500.00',
  leftToday: '420.50',
};

describe('BudgetCard', () => {
  it("shows what's left, the bar and today's share while the trip is on", () => {
    render(<BudgetCard budget={status} currency="EUR" canEdit onEdit={vi.fn()} />);
    expect(screen.getByText('€1,500.00 left')).toBeInTheDocument();
    expect(screen.getByText('€1,000.00 spent of €2,500.00')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Budget spent' })).toHaveAttribute(
      'aria-valuenow',
      '1000',
    );
    expect(screen.getByText('Left today')).toBeInTheDocument();
    expect(screen.getByText('€420.50')).toBeInTheDocument();
    expect(screen.getByText('€500.00 a day for the 3 days left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change the budget' })).toBeInTheDocument();
  });

  it('says how much over budget, with no daily share', () => {
    render(
      <BudgetCard
        budget={{
          ...status,
          spent: '2620.00',
          remaining: '-120.00',
          perDay: null,
          leftToday: null,
        }}
        currency="EUR"
        canEdit={false}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText('€120.00 over budget')).toBeInTheDocument();
    expect(screen.queryByText('Left today')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('gives the daily share for the whole trip before it starts', () => {
    render(
      <BudgetCard
        budget={{ ...status, daysLeft: 6, perDay: '250.00', leftToday: null }}
        currency="EUR"
        canEdit
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(/for the 6 days of the trip/)).toBeInTheDocument();
  });

  it('offers to set one to editors only', () => {
    const { rerender } = render(
      <BudgetCard budget={null} currency="EUR" canEdit onEdit={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Set a budget' })).toBeInTheDocument();
    rerender(<BudgetCard budget={null} currency="EUR" canEdit={false} onEdit={vi.fn()} />);
    expect(screen.queryByRole('region', { name: 'Budget' })).not.toBeInTheDocument();
  });

  it('shows the viewer\'s own budget as "My budget", with its own set and change actions', () => {
    const onEdit = vi.fn();
    const { rerender } = render(
      <BudgetCard budget={null} currency="EUR" canEdit onEdit={onEdit} personal />,
    );
    expect(screen.getByRole('region', { name: 'My budget' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Set my budget' }).click();
    expect(onEdit).toHaveBeenCalled();
    rerender(<BudgetCard budget={status} currency="EUR" canEdit onEdit={onEdit} personal />);
    expect(screen.getByText('€420.50')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change my budget' })).toBeInTheDocument();
  });
});
