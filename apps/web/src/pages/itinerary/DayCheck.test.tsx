import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DayCheck } from './DayCheck';
import type { DayPlan } from './queries';

const stop = (title: string, start: string, end: string) => ({
  activity: { id: title, title, startTime: null, durationMinutes: null, booking: null },
  start,
  end,
  durationMinutes: 60,
  durationEstimated: true,
  travel: null,
});
const plan = (issues: DayPlan['issues'] = []) =>
  ({
    stops: [stop('Castle', '09:30', '11:30'), stop('Market', '12:00', '13:15')],
    issues,
    travelMinutes: 40,
    startTime: '09:30',
    endTime: '13:15',
    backToStay: null,
    travelEstimated: false,
    freeFrom: null,
    freeUntil: null,
  }) as unknown as DayPlan;

describe('DayCheck', () => {
  it('sums up a fine day and opens the plan', () => {
    const onOpen = vi.fn();
    render(<DayCheck plan={plan()} loading={false} dayName="Day 2, Sun, Nov 15" onOpen={onOpen} />);
    const button = screen.getByRole('button', {
      name: 'Day plan for Day 2, Sun, Nov 15: 2 activities · 40 min travel · from 09:30',
    });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalled();
  });

  it('gives the end time only when the last length is set', () => {
    const set = plan();
    set.stops[1]!.durationEstimated = false;
    render(<DayCheck plan={set} loading={false} dayName="Day 2" onOpen={() => undefined} />);
    expect(screen.getByText('09:30–13:15')).toBeTruthy();
  });

  const closed = {
    kind: 'CLOSED',
    message: 'Closes at 13:00',
    activityId: 'Market',
    blocking: true,
  };
  const clash = { ...closed, kind: 'TIGHT', message: 'No time to get there' };
  const lunch = {
    kind: 'NO_LUNCH',
    message: 'No break for lunch',
    activityId: null,
    blocking: false,
  };
  const check = (issues: object[]) =>
    render(
      <DayCheck
        plan={plan(issues as DayPlan['issues'])}
        loading={false}
        dayName="Day 2"
        onOpen={() => undefined}
      />,
    );

  it('names the first problem and counts the other problems, not the advice', () => {
    check([lunch, closed, clash]);
    expect(screen.getByRole('button').textContent).toContain('Closes at 13:00 +1 more');
    expect(screen.queryByText(/lunch/)).toBeNull();
    expect(screen.getByRole('button').className).toContain('border-attention');
  });

  it('keeps advice quiet', () => {
    check([lunch]);
    expect(screen.getByText('No break for lunch')).toBeTruthy();
    expect(screen.getByRole('button').className).not.toContain('attention');
  });

  it('shows nothing for a day without plans', () => {
    const { container } = render(
      <DayCheck
        plan={{ ...plan(), stops: [] } as DayPlan}
        loading={false}
        dayName="Day 2"
        onOpen={() => undefined}
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});
