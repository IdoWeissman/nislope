import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Switch } from './Switch';

function Harness({ disabled }: { disabled?: boolean }) {
  const [on, setOn] = useState(false);
  return <Switch aria-label="Starting soon" checked={on} onChange={setOn} disabled={disabled} />;
}

const knob = () => screen.getByTestId('switch-knob');
const track = () => screen.getByTestId('switch-track');

describe('Switch', () => {
  it('toggles aria-checked, slides the knob across and turns the track accent', () => {
    render(<Harness />);
    const sw = screen.getByRole('switch', { name: 'Starting soon' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(track()).toHaveClass('bg-border-input');
    expect(knob()).not.toHaveClass('translate-x-4.5');

    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(track()).toHaveClass('bg-accent');
    expect(knob()).toHaveClass('translate-x-4.5');

    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('moves the knob and fades the track on the slide token, only behind motion-safe', () => {
    render(<Harness />);
    for (const [el, property] of [
      [knob(), 'motion-safe:transition-transform'],
      [track(), 'motion-safe:transition-colors'],
    ] as const) {
      expect(el).toHaveClass(
        property,
        'motion-safe:duration-(--duration-slide)',
        'motion-safe:ease-slide',
      );
      expect(el.className).not.toMatch(/(^|\s)transition-/);
    }
  });

  it('keeps the 44×26 track in a 44px hit area', () => {
    render(<Harness />);
    expect(track()).toHaveClass('h-[26px]', 'w-11');
    expect(track().parentElement).toHaveClass('h-11', 'w-14');
  });

  it('does nothing when disabled', () => {
    render(<Harness disabled />);
    const sw = screen.getByRole('switch', { name: 'Starting soon' });
    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toBeDisabled();
  });
});
