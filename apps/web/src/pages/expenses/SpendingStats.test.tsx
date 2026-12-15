import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SpendingStats } from './SpendingStats';

const stats = {
  __typename: 'SpendingStats' as const,
  total: '1000.00',
  byCategory: [
    { __typename: 'CategorySpending' as const, category: 'Food', amount: '420.00', percent: 42 },
    { __typename: 'CategorySpending' as const, category: 'Stay', amount: '380.00', percent: 38 },
    {
      __typename: 'CategorySpending' as const,
      category: 'Surf lessons',
      amount: '200.00',
      percent: 20,
    },
  ],
};

const show = (props: Partial<Parameters<typeof SpendingStats>[0]> = {}) =>
  render(
    <SpendingStats stats={stats} currency="EUR" category="" onCategory={vi.fn()} {...props} />,
  );

const toggle = () => screen.getByRole('button', { name: /Spending stats/ });

describe('SpendingStats', () => {
  beforeEach(() => localStorage.clear());

  it('starts collapsed, naming the top category', () => {
    show();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Most on Food, 42%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stay/ })).not.toBeInTheDocument();
  });

  it('opens to a bar per category with its amount and percent, and remembers it on this device', () => {
    const { unmount } = show();
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Food.*€420\.00.*42%/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Surf lessons.*€200\.00.*20%/ })).toBeInTheDocument();
    expect(screen.getByText('€1,000.00 in all')).toBeInTheDocument();
    unmount();

    show();
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('remembers closing it too', () => {
    localStorage.setItem('nislope:spending-stats', 'open');
    const { unmount } = show();
    fireEvent.click(toggle());
    unmount();
    show();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens from a link without changing the remembered choice', () => {
    const { unmount } = show({ startOpen: true });
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    unmount();
    show();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('filters the list to a category when its bar is tapped, and back to all on a second tap', () => {
    const onCategory = vi.fn();
    const { rerender } = show({ startOpen: true, onCategory });
    fireEvent.click(screen.getByRole('button', { name: /Stay/ }));
    expect(onCategory).toHaveBeenLastCalledWith('Stay');

    rerender(
      <SpendingStats
        stats={stats}
        currency="EUR"
        category="Stay"
        onCategory={onCategory}
        startOpen
      />,
    );
    const stay = screen.getByRole('button', { name: /Stay/ });
    expect(stay).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(stay);
    expect(onCategory).toHaveBeenLastCalledWith('');
  });

  it('also gives the total in the home currency', () => {
    show({ startOpen: true, home: { currency: 'ILS', rate: '4.0' } });
    expect(screen.getByText(/≈ ₪4,000\.00/)).toBeInTheDocument();
  });

  it('is hidden when the tab has no spending', () => {
    const { container } = show({ stats: { ...stats, total: '0.00', byCategory: [] } });
    expect(container).toBeEmptyDOMElement();
  });
});
