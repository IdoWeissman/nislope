import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, I18nManager } from 'react-native';
import { Segmented } from '../components/Segmented';

const OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'flights', label: 'Flights' },
  { value: 'stays', label: 'Stays' },
] as const;
type Value = (typeof OPTIONS)[number]['value'];

function Harness() {
  const [value, setValue] = useState<Value>('all');
  return <Segmented label="Show" value={value} options={[...OPTIONS]} onChange={setValue} />;
}

/** Lay the segments out as a phone would: 4px track padding, 4px gaps, 80px wide each. */
async function layOut() {
  for (const [i, o] of OPTIONS.entries()) {
    await fireEvent(screen.getByRole('tab', { name: o.label }), 'layout', {
      nativeEvent: { layout: { x: 4 + i * 84, y: 4, width: 80, height: 44 } },
    });
  }
}

const at = (x: number) => ({ width: 80, transform: [{ translateX: x }] });

async function renderWithReduceMotion(reduce: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
  await render(<Harness />);
  await layOut();
}

const initialRtl = I18nManager.isRTL;
afterEach(() => {
  I18nManager.isRTL = initialRtl;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Segmented', () => {
  it('slides the one highlight to the chosen segment', async () => {
    await renderWithReduceMotion(false);
    const highlight = screen.getByTestId('segmented-highlight');
    expect(highlight).toHaveStyle(at(4));

    jest.useFakeTimers();
    await fireEvent.press(screen.getByRole('tab', { name: 'Stays' }));
    expect(screen.getByRole('tab', { name: 'Stays' })).toBeSelected();
    await act(() => jest.advanceTimersByTime(100));
    expect(highlight).not.toHaveStyle(at(4));
    expect(highlight).not.toHaveStyle(at(172));
    await act(() => jest.advanceTimersByTime(300));
    expect(highlight).toHaveStyle(at(172));
  });

  it('switches instantly when the phone asks for reduced motion', async () => {
    await renderWithReduceMotion(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Flights' }));
    expect(screen.getByTestId('segmented-highlight')).toHaveStyle(at(88));
  });

  it('measures the highlight from the left edge when the layout runs right to left', async () => {
    I18nManager.isRTL = true;
    await renderWithReduceMotion(true);
    const highlight = screen.getByTestId('segmented-highlight');
    // `end` is the left edge there; `left` or `start` would anchor it to the right one.
    expect(highlight).toHaveStyle({ end: 0, ...at(4) });
    expect(highlight).not.toHaveStyle({ start: 0 });
    expect(highlight).not.toHaveStyle({ left: 0 });
    await fireEvent.press(screen.getByRole('tab', { name: 'Stays' }));
    expect(highlight).toHaveStyle({ end: 0, ...at(172) });
  });

  it('keeps the tablist and one selected tab', async () => {
    await renderWithReduceMotion(false);
    expect(screen.getByLabelText('Show')).toHaveProp('accessibilityRole', 'tablist');
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
  });

  it('is a radio group with one checked radio for a form choice', async () => {
    await render(
      <Segmented
        label="Expense type"
        kind="radio"
        value="shared"
        onChange={() => undefined}
        options={[
          { value: 'shared', label: 'Shared' },
          { value: 'personal', label: 'Personal' },
        ]}
      />,
    );
    expect(screen.getByLabelText('Expense type')).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByRole('radio', { name: 'Shared', checked: true })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Personal', checked: false })).toBeTruthy();
  });
});
