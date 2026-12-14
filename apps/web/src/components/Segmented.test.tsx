import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Segmented } from './Segmented';

const OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'flights', label: 'Flights' },
  { value: 'stays', label: 'Stays' },
] as const;
type Value = (typeof OPTIONS)[number]['value'];

function Harness({ kind }: { kind?: 'tabs' | 'radio' }) {
  const [value, setValue] = useState<Value>('all');
  return (
    <Segmented label="Show" kind={kind} options={[...OPTIONS]} value={value} onChange={setValue} />
  );
}

// jsdom has no layout: give each segment a box (80px wide, 4px apart, after the 4px track padding).
const LABELS = OPTIONS.map((o) => o.label);
let restore: (() => void) | undefined;
beforeEach(() => {
  const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!;
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
  const index = (el: HTMLElement) => LABELS.indexOf(el.textContent as (typeof LABELS)[number]);
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === 'BUTTON' ? 4 + index(this) * 84 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === 'BUTTON' ? 80 : 260;
    },
  });
  restore = () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', left);
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width);
  };
});
afterEach(() => restore?.());

const highlight = () => screen.getByTestId('segmented-highlight');

describe('Segmented', () => {
  it('draws one highlight under the selected segment and slides it to a newly chosen one', () => {
    render(<Harness />);
    expect(highlight().style.width).toBe('80px');
    expect(highlight().style.transform).toBe('translateX(4px)');

    fireEvent.click(screen.getByRole('tab', { name: 'Stays' }));
    expect(screen.getAllByTestId('segmented-highlight')).toHaveLength(1);
    expect(highlight().style.transform).toBe('translateX(172px)');
    expect(highlight()).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps one tab stop and moves the choice with arrows, Home and End', () => {
    render(<Harness />);
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(screen.getAllByRole('tab').filter((t) => t.tabIndex === 0)).toEqual([tab('All')]);

    fireEvent.keyDown(tab('All'), { key: 'ArrowRight' });
    expect(tab('Flights')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Flights')).toHaveFocus();
    fireEvent.keyDown(tab('Flights'), { key: 'End' });
    expect(tab('Stays')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Stays'), { key: 'ArrowRight' });
    expect(tab('All')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('All'), { key: 'ArrowLeft' });
    expect(tab('Stays')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Stays'), { key: 'Home' });
    expect(tab('All')).toHaveAttribute('aria-selected', 'true');
    expect(highlight().style.transform).toBe('translateX(4px)');
  });

  it('uses radio roles for form choices', () => {
    render(<Harness kind="radio" />);
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'All' }), { key: 'ArrowDown' });
    expect(screen.getByRole('radio', { name: 'Flights' })).toBeChecked();
  });
});
