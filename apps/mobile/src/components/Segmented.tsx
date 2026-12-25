import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../lib/useReduceMotion';
import { colors, font, motion, radius } from '../theme/tokens';
import { Text } from './Text';

type Box = { x: number; width: number };

const SLIDE_EASING = Easing.bezier(...motion.slide.easing);

/**
 * Segmented control (rules §1.5): muted track, 44px segments, the chosen one white and lifted.
 * The white highlight is one view that slides to the chosen segment (motion token `slide`), or
 * jumps there when the phone asks for reduced motion. `kind` "tabs" (a tab list) is for choosing a
 * view, "radio" (a radio group) for a choice in a form, as on the web.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  kind = 'tabs',
  disabled = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** "tabs" for view filters, "radio" for form choices. */
  kind?: 'tabs' | 'radio';
  /** Shows the choice but can't change it (say why next to it). */
  disabled?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [anim] = useState(() => ({ x: new Animated.Value(0), width: new Animated.Value(0) }));
  const shown = useRef<Box | null>(null);
  const target = boxes[value];

  useEffect(() => {
    if (!target) return;
    const from = shown.current;
    shown.current = target;
    if (!from || reduceMotion.current) {
      anim.x.setValue(target.x);
      anim.width.setValue(target.width);
      return;
    }
    const slide = (v: Animated.Value, toValue: number) =>
      Animated.timing(v, {
        toValue,
        duration: motion.slide.duration,
        easing: SLIDE_EASING,
        useNativeDriver: false,
      });
    const run = Animated.parallel([slide(anim.x, target.x), slide(anim.width, target.width)]);
    run.start();
    return () => run.stop();
  }, [target, anim, reduceMotion]);

  return (
    <View
      accessibilityRole={kind === 'tabs' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={label}
      style={styles.track}
    >
      {target && (
        <Animated.View
          testID="segmented-highlight"
          pointerEvents="none"
          style={[
            styles.highlight,
            // onLayout's x and translateX count from the left in every language, so the highlight
            // starts from the left edge too: `end` when the layout runs right to left.
            I18nManager.isRTL ? { end: 0 } : { start: 0 },
            { width: anim.width, transform: [{ translateX: anim.x }] },
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole={kind === 'tabs' ? 'tab' : 'radio'}
            accessibilityState={
              kind === 'tabs' ? { selected: on, disabled } : { checked: on, disabled }
            }
            disabled={disabled}
            onPress={() => onChange(o.value)}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              setBoxes((b) =>
                b[o.value]?.x === x && b[o.value]?.width === width
                  ? b
                  : { ...b, [o.value]: { x, width } },
              );
            }}
            style={[styles.segment, on && !target && styles.on]}
          >
            <Text
              variant="ui"
              color={on ? colors.ink : disabled ? colors.inkMuted : colors.inkSecondary}
              style={{ fontFamily: on ? font.bold : font.semibold }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.control,
    padding: 4,
    gap: 4,
  },
  segment: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.control - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // the one shadow a segment may have (shadow-segment: 0 1px 2px ink/8%)
  on: {
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(16, 25, 27, 0.08)',
  },
  highlight: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    borderRadius: radius.control - 2,
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(16, 25, 27, 0.08)',
  },
});
