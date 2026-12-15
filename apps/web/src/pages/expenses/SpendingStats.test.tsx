import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SpendingStats } from './SpendingStats';

function day(d: string, counted: string, leftOut: string) {
  return { __typename: 'DaySpending' as const, day: d, counted, leftOut };
}
const bucket = (counted: string, leftOut: string) => ({
  __typename: 'SpendingBucket' as const,
  counted,
  leftOut,
});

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
  byDay: [
    day('2027-03-01', '300.00', '640.00'),
    day('2027-03-02', '120.00', '0.00'),
    day('2027-03-03', '0.00', '0.00'),
  ],
  before: null,
  after: null,
  budgetPerDay: null as string | null,
  averagePerDay: '210.00' as string | null,
  averageVsBudget: null as string | null,
  today: '2027-03-02',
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

  describe('by day', () => {
    const days = () =>
      within(screen.getByRole('list', { name: 'Spending by day' })).getAllByRole('listitem');

    it('has a bar per trip day that reads its spending, left-out part included', () => {
      show({ startOpen: true });
      expect(days().map((d) => d.textContent)).toEqual([
        expect.stringMatching(/Mon, Mar 1: €940\.00, of which €640\.00 left out of the budget/),
        expect.stringMatching(/Tue, Mar 2: €120\.00$/),
        expect.stringMatching(/Wed, Mar 3: nothing spent$/),
      ]);
    });

    it('opens on the day chart from a link, scrolled into view, without changing the remembered choice', () => {
      const scroll = vi.fn();
      Element.prototype.scrollIntoView = scroll;
      const { unmount } = show({ showDays: true });
      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
      expect(scroll).toHaveBeenCalledWith({ block: 'center' });
      unmount();
      show();
      expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    });

    it('marks today', () => {
      show({ startOpen: true });
      expect(days()[1]).toHaveAttribute('aria-current', 'date');
      expect(days()[0]).not.toHaveAttribute('aria-current');
    });

    it('adds Before the trip and After the trip bars only when there was spending then', () => {
      const { unmount } = show({ startOpen: true });
      expect(screen.queryByText(/Before the trip/)).toBeNull();
      expect(screen.queryByText(/After the trip/)).toBeNull();
      unmount();

      show({
        startOpen: true,
        stats: { ...stats, before: bucket('200.00', '0.00'), after: bucket('0.00', '15.00') },
      });
      expect(days()).toHaveLength(5);
      expect(days()[0]).toHaveTextContent(/Before the trip: €200\.00$/);
      expect(days()[4]).toHaveTextContent(
        /After the trip: €15\.00, of which €15\.00 left out of the budget$/,
      );
    });

    it('draws the budget line, and says which days went over it and which stayed under', () => {
      show({ startOpen: true, stats: { ...stats, budgetPerDay: '250.00' } });
      expect(screen.getByText('Budget line: €250.00 a day')).toBeInTheDocument();
      expect(days()[0]).toHaveTextContent(
        /€940\.00, of which €640\.00 left out of the budget, over the line$/,
      );
      expect(days()[1]).toHaveTextContent(/Tue, Mar 2: €120\.00, under the line$/);
    });

    it('caps a Before the trip bar taller than the trip days, and writes its amount on it', () => {
      show({ startOpen: true, stats: { ...stats, before: bucket('2000.00', '0.00') } });
      const before = days()[0]!;
      expect(before).toHaveTextContent(/Before the trip: €2,000\.00$/);
      expect(within(before).getByText('€2,000.00', { selector: '[aria-hidden]' })).toBeVisible();
      // The tallest trip day still fills the plot.
      expect(days()[1]!.querySelector('[data-bar]')).toHaveStyle({ height: '100%' });
      expect(before.querySelector('[data-bar]')).toHaveStyle({ height: '100%' });
    });

    it('has no budget line without a budget', () => {
      show({ startOpen: true });
      expect(screen.queryByText(/Budget line/)).toBeNull();
    });
  });

  describe('average per day', () => {
    const open = (patch: Partial<typeof stats>) => {
      show({ stats: { ...stats, ...patch }, startOpen: true });
      return screen.getByRole('group', { name: 'Average per day' });
    };

    it('shows the average on its own without a budget', () => {
      const avg = open({});
      expect(avg).toHaveTextContent('Average per day€210.00');
      expect(avg).not.toHaveTextContent(/budget/i);
    });

    it('compares it with the budget line when it is under', () => {
      const avg = open({ budgetPerDay: '416.66', averageVsBudget: '-206.66' });
      expect(within(avg).getByText('€206.66 under the budget’s €416.66 a day')).toBeInTheDocument();
    });

    it('compares it with the budget line when it is over', () => {
      const avg = open({ budgetPerDay: '133.33', averageVsBudget: '76.67' });
      expect(within(avg).getByText('€76.67 over the budget’s €133.33 a day')).toBeInTheDocument();
    });

    it('says when it is right on the budget line', () => {
      const avg = open({ budgetPerDay: '210.00', averageVsBudget: '0.00' });
      expect(within(avg).getByText('Right on the budget’s €210.00 a day')).toBeInTheDocument();
    });

    it('shows nothing before the trip starts', () => {
      show({ stats: { ...stats, averagePerDay: null, budgetPerDay: '416.66' }, startOpen: true });
      expect(screen.queryByRole('group', { name: 'Average per day' })).not.toBeInTheDocument();
    });
  });
});
