const WAIT = 400;
const SAME_SPOT = 24;

let last = { x: 0, y: 0 };
let guard = { until: 0, ...last };

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => (last = { x: e.clientX, y: e.clientY }), true);
  document.addEventListener(
    'click',
    (e) => {
      if (Date.now() > guard.until) return;
      const doubled = e.detail > 1 || (e as PointerEvent).pointerType === 'touch';
      if (!doubled || Math.hypot(e.clientX - guard.x, e.clientY - guard.y) > SAME_SPOT) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
}

/**
 * Called when a tap opens or closes something: the second tap of a double tap would land on
 * whatever is now in that spot (Save under Edit, the tab bar under Remove), so it's dropped.
 */
export function ignoreSecondTap() {
  guard = { until: Date.now() + WAIT, ...last };
}
