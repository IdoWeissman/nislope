import { expect, it, vi } from 'vitest';
import { ignoreSecondTap } from './secondTap';

it('drops the second tap of a double tap, and nothing else', () => {
  vi.useFakeTimers();
  const pressed = vi.fn();
  document.addEventListener('click', pressed);
  const click = (x: number, detail: number) =>
    document.body.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: x, clientY: 10, detail }),
    );
  document.body.dispatchEvent(
    new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 10 }),
  );
  ignoreSecondTap();
  click(104, 2);
  expect(pressed).not.toHaveBeenCalled();
  click(200, 2); // somewhere else
  click(100, 0); // the keyboard
  expect(pressed).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(500);
  click(100, 2);
  expect(pressed).toHaveBeenCalledTimes(3);
  document.removeEventListener('click', pressed);
  vi.useRealTimers();
});
