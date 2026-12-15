import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Follows the phone's reduce-motion setting (rules §1.8). A ref, so a change doesn't re-render:
 * read it when starting an animation and jump to the end when it's on.
 */
export function useReduceMotion() {
  const reduce = useRef(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) reduce.current = on;
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
      reduce.current = on;
    });
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}
