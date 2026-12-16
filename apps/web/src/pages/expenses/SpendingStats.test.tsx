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
  leftOut: '640.00',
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
  today: '2027-03-02',
};

const show = (props: Partial<Parameters<typeof SpendingStats>[0]> = {}) =>
  render(
    <SpendingStats stats={stats} currency="EUR" category="" onCategory={vi.fn()} {...props} />,
  );

const toggle = () => screen.getByRole('button', { name: /Spending stats/ });

describe('SpendingStats', () => {
  beforeEach(() => localStorage.clear());

  it('starts collapsed; mid-trip it gives the pace against the plan', () => {
    show({ stats: { ...stats, budgetPerDay: '250.00' } });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('€210.00 a day so far · plan €250.00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stay/ })).not.toBeInTheDocument();
  });

  it('names the top category when the trip is not on', () => {
    show({ stats: { ...stats, averagePerDay: null, today: '2027-02-01' } });
    expect(screen.getByText('Most on Food, 42%')).toBeInTheDocument();
  });

  it('opens to a bar per category with its amount and percent, and remembers it on this device', () => {
    const { unmount } = show();
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Food.*€420\.00.*42%/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Surf lessons.*€200\.00.*20%/ })).toBeInTheDocument();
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

  it('opens from a link, brought into view, without changing the remembered choice', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { unmount } = show({ startOpen: true });
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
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

  it('says how much is left out of the budget, not the total the tiles above already give', () => {
    const { unmount } = show({ startOpen: true });
    expect(screen.getByText('€640.00 of it left out of the budget')).toBeInTheDocument();
    expect(screen.queryByText(/in all/)).toBeNull();
    unmount();
    show({ startOpen: true, stats: { ...stats, leftOut: '0.00' } });
    expect(screen.queryByText(/of it left out of the budget/)).toBeNull();
  });

  it('says what a category tap did to the list below, with a way to get there', () => {
    const onShowList = vi.fn();
    show({ startOpen: true, category: 'Stay', matching: 2, onShowList });
    const result = screen.getByRole('status');
    expect(result).toHaveTextContent('2 Stay expenses in the list below');
    fireEvent.click(within(result).getByRole('button', { name: 'Show them' }));
    expect(onShowList).toHaveBeenCalled();
  });

  it('asks to choose a category, which works with a mouse as well as a tap', () => {
    show({ startOpen: true });
    expect(screen.getByText('Choose a category to show only its expenses.')).toBeInTheDocument();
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
        expect.stringMatching(/Today, Tue, Mar 2: €120\.00$/),
        expect.stringMatching(/Wed, Mar 3, still to come: nothing spent$/),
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
      expect(days()[1]).toHaveTextContent(/Today, Tue, Mar 2: €120\.00, under the line$/);
    });

    it('calls the line yours on Mine', () => {
      show({ startOpen: true, mine: true, stats: { ...stats, budgetPerDay: '133.33' } });
      expect(screen.getByText('Your budget line: €133.33 a day')).toBeInTheDocument();
    });

    it('shows a day’s amount above the chart, today first, and another day’s when it is chosen', () => {
      show({ startOpen: true, stats: { ...stats, budgetPerDay: '250.00' } });
      const readout = screen.getByTestId('day-readout');
      expect(readout).toHaveTextContent('Today, Tue, Mar 2: €120.00, under the line');
      const monday = screen.getByRole('button', { name: /^Mon, Mar 1/ });
      fireEvent.click(monday);
      expect(monday).toHaveAttribute('aria-pressed', 'true');
      expect(readout).toHaveTextContent(
        'Mon, Mar 1: €940.00, of which €640.00 left out of the budget, over the line',
      );
    });

    it('lets the keyboard scroll a chart wider than the card', () => {
      const wide = vi
        .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return this.dataset.testid === 'day-chart' ? 900 : 0;
        });
      const narrow = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
      try {
        show({ startOpen: true });
        const scroller = screen.getByRole('region', { name: /Spending by day, scrolls sideways/ });
        expect(scroller).toHaveAttribute('tabindex', '0');
      } finally {
        wide.mockRestore();
        narrow.mockRestore();
      }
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

    it('sets it beside the plan, never a verdict that could argue with Left today', () => {
      const avg = open({ budgetPerDay: '416.66' });
      expect(avg).toHaveTextContent('Average per day€210.00');
      expect(within(avg).getByText('Plan: €416.66 a day')).toBeInTheDocument();
      expect(avg).not.toHaveTextContent(/under|over/);
    });

    it('calls the plan yours on Mine', () => {
      show({ stats: { ...stats, budgetPerDay: '133.33' }, startOpen: true, mine: true });
      const avg = screen.getByRole('group', { name: 'Average per day' });
      expect(within(avg).getByText('Your plan: €133.33 a day')).toBeInTheDocument();
    });

    it('shows nothing before the trip starts', () => {
      show({ stats: { ...stats, averagePerDay: null, budgetPerDay: '416.66' }, startOpen: true });
      expect(screen.queryByRole('group', { name: 'Average per day' })).not.toBeInTheDocument();
    });
  });
});
