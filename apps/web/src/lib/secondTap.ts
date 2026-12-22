const WAIT = 400;
const SAME_SPOT = 24;

let last = { x: 0, y: 0 };
if (typeof document !== 'undefined')
  document.addEventListener('pointerdown', (e) => (last = { x: e.clientX, y: e.clientY }), true);

/**
 * Called when a tap opens or closes something: the second tap of a double tap would land on
 * whatever is now in that spot (Save under Edit, the tab bar under Remove), so it's dropped.
 */
export function ignoreSecondTap() {
  const { x, y } = last;
  const swallow = (e: MouseEvent) => {
    const doubled = e.detail > 1 || (e as PointerEvent).pointerType === 'touch';
    if (!doubled || Math.hypot(e.clientX - x, e.clientY - y) > SAME_SPOT) return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('click', swallow, true);
  setTimeout(() => document.removeEventListener('click', swallow, true), WAIT);
}
