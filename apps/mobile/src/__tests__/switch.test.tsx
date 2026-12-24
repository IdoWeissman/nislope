import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, I18nManager } from 'react-native';
import { SwitchRow } from '../components/Switch';
import { colors } from '../theme/tokens';

function Harness({ disabled }: { disabled?: boolean }) {
  const [on, setOn] = useState(false);
  return <SwitchRow title="Starting soon" value={on} onChange={setOn} disabled={disabled} />;
}

/** Animated colours come out as rgba(): the token's hex in that form. */
const rgba = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, 1)`;
};
const knobAt = (x: number) => ({ transform: [{ translateX: x }] });
const knob = () => screen.getByTestId('switch-knob');
const track = () => screen.getByTestId('switch-track');

async function renderWithReduceMotion(reduce: boolean, disabled?: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
  await render(<Harness disabled={disabled} />);
}

const initialRtl = I18nManager.isRTL;
afterEach(() => {
  I18nManager.isRTL = initialRtl;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('SwitchRow', () => {
  it('slides the knob across and fades the track to accent', async () => {
    await renderWithReduceMotion(false);
    const sw = screen.getByRole('switch', { name: 'Starting soon' });
    expect(sw).not.toBeChecked();
    expect(knob()).toHaveStyle(knobAt(0));
    expect(track()).toHaveStyle({ backgroundColor: rgba(colors.borderInput) });

    jest.useFakeTimers();
    await fireEvent.press(sw);
    expect(sw).toBeChecked();
    await act(() => jest.advanceTimersByTime(100));
    expect(knob()).not.toHaveStyle(knobAt(0));
    expect(knob()).not.toHaveStyle(knobAt(18));
    await act(() => jest.advanceTimersByTime(300));
    expect(knob()).toHaveStyle(knobAt(18));
    expect(track()).toHaveStyle({ backgroundColor: rgba(colors.accent) });
  });

  it('flips instantly when the phone asks for reduced motion', async () => {
    await renderWithReduceMotion(true);
    await fireEvent.press(screen.getByRole('switch', { name: 'Starting soon' }));
    expect(knob()).toHaveStyle(knobAt(18));
    expect(track()).toHaveStyle({ backgroundColor: rgba(colors.accent) });
  });

  it('slides the knob left, inside the track, when the layout runs right to left', async () => {
    I18nManager.isRTL = true;
    await renderWithReduceMotion(true);
    expect(knob()).toHaveStyle(knobAt(0));
    await fireEvent.press(screen.getByRole('switch', { name: 'Starting soon' }));
    expect(knob()).toHaveStyle(knobAt(-18));
  });

  it('keeps the 44×26 track and stays put when disabled', async () => {
    await renderWithReduceMotion(true, true);
    expect(track()).toHaveStyle({ width: 44, height: 26 });
    const sw = screen.getByRole('switch', { name: 'Starting soon' });
    await fireEvent.press(sw);
    expect(sw).not.toBeChecked();
    expect(sw).toBeDisabled();
  });
});
