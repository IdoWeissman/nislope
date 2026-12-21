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
  notInAverage: {
    __typename: 'NotInAverage' as const,
    beforeTrip: '0.00',
    laterDays: '0.00',
    afterTrip: '0.00',
  },
  today: '2027-03-02',
};

const show = (props: Partial<Parameters<typeof SpendingStats>[0]> = {}) =>
  render(
    <SpendingStats stats={stats} currency="EUR" category="" onCategory={vi.fn()} {...props} />,
  );

const toggle = () => screen.getByRole('button', { name: /Spending stats/ });

describe('SpendingStats', () => {
  beforeEach(() => localStorage.clear());

  it('starts collapsed; mid-trip it gives the pace', () => {
    show({ stats: { ...stats, budgetPerDay: '250.00' } });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(toggle()).toHaveAccessibleName('Spending stats');
    expect(toggle()).toHaveAccessibleDescription('€210.00 a day so far');
    expect(screen.queryByRole('button', { name: /Stay/ })).not.toBeInTheDocument();
  });

  it('leads the collapsed line with the Budget card’s Left today, in bold, red when over', () => {
    show({ stats: { ...stats, budgetPerDay: '250.00' }, leftToday: '-22.20' });
    // Held together: no break inside "Left today −€22.20".
    expect(toggle()).toHaveAccessibleDescription(
      /^Left\stoday\s−\u2060€22\.20 · €210\.00 a day so far$/,
    );
    const verdict = screen.getByText(/^Left\stoday\s−\u2060€22\.20$/);
    expect(verdict).toHaveClass('font-semibold', 'text-negative-ink');
  });

  it('says the stats count every expense when the list is searched or filtered', () => {
    const { unmount } = show({ startOpen: true });
    expect(screen.queryByText(/Counts every expense/)).toBeNull();
    unmount();
    show({ startOpen: true, listFiltered: true });
    expect(
      screen.getByText('Counts every expense, not only the ones the list shows.'),
    ).toBeInTheDocument();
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
    expect(
      screen.getByText('€640.00 of the €1,000.00 is left out of the budget'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/in all/)).toBeNull();
    unmount();
    show({ startOpen: true, stats: { ...stats, leftOut: '0.00' } });
    expect(screen.queryByText(/is left out of the budget/)).toBeNull();
  });

  it('says what a category tap did to the list below, with a way to get there', () => {
    const onShowList = vi.fn();
    show({ startOpen: true, category: 'Stay', matching: 2, onShowList });
    expect(screen.getByRole('status')).toHaveTextContent('2 Stay expenses in the list below');
    fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
    expect(onShowList).toHaveBeenCalled();
  });

  it('offers a way out when the search or filters hide every expense of the chosen category', () => {
    const onClearFilters = vi.fn();
    show({ startOpen: true, category: 'Stay', matching: 0, onClearFilters });
    const result = screen.getByRole('status');
    expect(result).toHaveTextContent('Your search or filters hide every Stay expense');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it('keeps the Show them button out of the announcement', () => {
    show({ startOpen: true, category: 'Stay', matching: 2, onShowList: vi.fn() });
    expect(screen.getByRole('status')).toHaveTextContent(/^2 Stay expenses in the list below$/);
    expect(screen.getByRole('button', { name: 'Show them' })).toBeInTheDocument();
  });

  it('asks to choose a category, which works with a mouse as well as a tap', () => {
    show({ startOpen: true });
    expect(screen.getByText('Choose a category to show only its expenses.')).toBeInTheDocument();
  });

  it('reads that hint with each category button, so a screen reader knows what it does', () => {
    show({ startOpen: true });
    expect(screen.getByRole('button', { name: /Stay/ })).toHaveAccessibleDescription(
      'Choose a category to show only its expenses.',
    );
  });

  it('is hidden when the tab has no spending', () => {
    const { container } = show({ stats: { ...stats, total: '0.00', byCategory: [] } });
    expect(container).toBeEmptyDOMElement();
  });

  describe('by day', () => {
    const days = () =>
      within(screen.getByRole('radiogroup', { name: 'Spending by day' })).getAllByRole('radio');

    it('has a bar per trip day that reads its spending, left-out part included', () => {
      show({ startOpen: true });
      expect(days().map((d) => d.textContent)).toEqual([
        expect.stringMatching(/Mon, Mar 1: €940\.00, of which €640\.00 left out of the budget$/),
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

    const legend = () => screen.getByRole('list', { name: 'Key' });

    it('keeps the key short: no whole-trip budget line, no verdict on a day', () => {
      show({ startOpen: true, stats: { ...stats, budgetPerDay: '250.00' }, todayShare: '347.40' });
      const items = within(legend()).getAllByRole('listitem');
      expect(items.map((k) => k.textContent)).toEqual(['In the budget', 'Left out of the budget']);
      expect(within(legend()).queryByText(/per day/)).toBeNull();
      expect(days()[0]).toHaveTextContent(
        /Mon, Mar 1: €940\.00, of which €640\.00 left out of the budget$/,
      );
      expect(days()[1]).toHaveTextContent(/Today, Tue, Mar 2: €120\.00$/);
    });

    it('shows a day’s amount above the chart, today first, and another day’s when it is chosen', () => {
      show({ startOpen: true, stats: { ...stats, budgetPerDay: '250.00' } });
      const readout = screen.getByTestId('day-readout');
      expect(readout).toHaveTextContent('Today, Tue, Mar 2: €120.00');
      const monday = screen.getByRole('radio', { name: /^Mon, Mar 1/ });
      fireEvent.click(monday);
      expect(monday).toHaveAttribute('aria-checked', 'true');
      expect(readout).toHaveTextContent('Mon, Mar 1: €940.00');
      expect(screen.getByTestId('day-readout-detail')).toHaveTextContent(
        '€640.00 left out of the budget',
      );
    });

    it('gives today its share of what’s left and the Budget card’s Left today, under its amount', () => {
      show({
        startOpen: true,
        stats: { ...stats, budgetPerDay: '250.00' },
        leftToday: '-22.20',
        todayShare: '347.40',
      });
      expect(screen.getByTestId('day-readout')).toHaveTextContent(/^Today, Tue, Mar 2: €120\.00$/);
      expect(screen.getByTestId('day-readout-detail')).toHaveTextContent(
        /^Today’s\sshare\s€347\.40 · Left\stoday\s−\u2060€22\.20$/,
      );
      // The tick on today's bar is that share, marked where the detail line starts.
      expect(screen.getByTestId('today-share')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('radio', { name: /^Mon, Mar 1/ }));
      expect(screen.getByTestId('day-readout-detail')).not.toHaveTextContent(/Left today/);
    });

    it('offers a way back to today once another day is chosen', () => {
      show({ startOpen: true });
      expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();
      fireEvent.click(screen.getByRole('radio', { name: /^Mon, Mar 1/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Back to today' }));
      expect(screen.getByTestId('day-readout')).toHaveTextContent(/^Today, Tue, Mar 2/);
      expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();
      // Keyboard focus lands on today's bar, not the page.
      expect(screen.getByRole('radio', { name: /^Today, Tue, Mar 2/ })).toHaveFocus();
    });

    it('outlines spending booked for later days and keys it', () => {
      show({
        startOpen: true,
        stats: {
          ...stats,
          byDay: [stats.byDay[0]!, stats.byDay[1]!, day('2027-03-03', '80.00', '0.00')],
        },
      });
      const key = within(screen.getByRole('list', { name: 'Key' })).getAllByRole('listitem');
      expect(key.map((k) => k.textContent)).toContain('Booked for later days');
    });

    it('is one keyboard stop: the arrow keys move between days', () => {
      show({ startOpen: true });
      const [monday, today, wednesday] = days();
      expect(days().map((d) => d.tabIndex)).toEqual([-1, 0, -1]);
      fireEvent.keyDown(today!, { key: 'ArrowRight' });
      expect(wednesday).toHaveAttribute('aria-checked', 'true');
      expect(wednesday).toHaveFocus();
      fireEvent.keyDown(wednesday!, { key: 'Home' });
      expect(monday).toHaveFocus();
      fireEvent.keyDown(monday!, { key: 'ArrowLeft' });
      expect(monday).toHaveAttribute('aria-checked', 'true');
      fireEvent.keyDown(monday!, { key: 'End' });
      expect(wednesday).toHaveFocus();
      expect(screen.getByTestId('day-readout')).toHaveTextContent(
        'Wed, Mar 3, still to come: nothing spent',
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

    it('has no budget mark without a budget', () => {
      show({ startOpen: true });
      expect(screen.queryByText(/budget per day/i)).toBeNull();
      expect(screen.queryByTestId('today-share')).toBeNull();
    });

    it('puts the day chart first while the trip is on, so today’s answer leads on a phone', () => {
      const { unmount } = show({ startOpen: true });
      const byDay = screen.getByRole('heading', { name: 'By day' });
      const average = screen.getByRole('heading', { name: 'Average per day' });
      expect(
        byDay.compareDocumentPosition(average) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      unmount();
      show({ startOpen: true, stats: { ...stats, today: '2027-04-01' } });
      expect(
        screen
          .getByRole('heading', { name: 'By day' })
          .compareDocumentPosition(screen.getByRole('heading', { name: 'Average per day' })) &
          Node.DOCUMENT_POSITION_PRECEDING,
      ).toBeTruthy();
    });
  });

  describe('average per day', () => {
    const open = (patch: Partial<typeof stats>) => {
      show({ stats: { ...stats, ...patch }, startOpen: true });
      return screen.getByRole('group', { name: 'Average per day' });
    };

    it('shows the average on its own without a budget', () => {
      const avg = open({});
      expect(avg).toHaveTextContent(/^Average per day€210\.00/);
      expect(avg).not.toHaveTextContent(/budget per day/i);
    });

    it('says what it counts and over which days, so it reconciles with the totals above', () => {
      expect(
        within(open({})).getByText(
          /^Spending in the budget over 2 trip days so far \(Mar\s1–\u20602\)$/,
        ),
      ).toBeInTheDocument();
    });

    it('sets it beside the budget per day, never a verdict that could argue with Left today', () => {
      const avg = open({ budgetPerDay: '416.66' });
      expect(avg).toHaveTextContent(/^Average per day€210\.00/);
      expect(within(avg).getByText('Budget per day, whole trip: €416.66')).toBeInTheDocument();
      expect(avg).not.toHaveTextContent(/under|over the (line|budget)/);
    });

    it('calls it your budget per day on Mine', () => {
      show({ stats: { ...stats, budgetPerDay: '133.33' }, startOpen: true, mine: true });
      const avg = screen.getByRole('group', { name: 'Average per day' });
      expect(within(avg).getByText('Your budget per day, whole trip: €133.33')).toBeInTheDocument();
    });

    it('says what budget spending it leaves out, so it squares with Left today', () => {
      const avg = open({
        budgetPerDay: '416.66',
        notInAverage: { ...stats.notInAverage, beforeTrip: '200.00', laterDays: '163.70' },
      });
      expect(
        within(avg).getByText('Not in it: €200.00 before the trip · €163.70 booked for later days'),
      ).toBeInTheDocument();
    });

    it('says nothing more when it leaves nothing out', () => {
      expect(open({})).not.toHaveTextContent(/Not in it/);
    });

    it('shows nothing before the trip starts', () => {
      show({ stats: { ...stats, averagePerDay: null, budgetPerDay: '416.66' }, startOpen: true });
      expect(screen.queryByRole('group', { name: 'Average per day' })).not.toBeInTheDocument();
    });
  });
});
