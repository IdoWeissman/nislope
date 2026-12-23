import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../lib/useReduceMotion';
import { colors, font, motion, space, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/**
 * A setting that is on or off (rules §2 · 12 on a phone): the title and its muted line, then the
 * web's 44×26 track in a 56×44 hit area. The whole row toggles it, and reads as one switch.
 * The knob slides across and the track fades to `accent` on `motion.slide`, or jumps there when the
 * phone asks for reduced motion.
 */
export function SwitchRow({
  title,
  description,
  value,
  onChange,
  disabled = false,
  first = false,
  testID,
}: {
  title: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** The first row in a list has no hairline above it. */
  first?: boolean;
  testID?: string;
}) {
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    const to = value ? 1 : 0;
    if (reduceMotion.current) {
      progress.setValue(to);
      return;
    }
    const run = Animated.timing(progress, {
      toValue: to,
      duration: motion.slide.duration,
      easing: SLIDE_EASING,
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [value, progress, reduceMotion]);
  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.borderInput, colors.accent],
  });
  // The off end is the right one when the layout runs right to left, and translateX never mirrors.
  const travel = I18nManager.isRTL ? -KNOB_TRAVEL : KNOB_TRAVEL;
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, travel] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      testID={testID}
      style={[styles.row, !first && styles.rule, disabled && styles.off]}
    >
      <View style={styles.label}>
        <Text variant="ui" style={styles.title}>
          {title}
        </Text>
        {description ? (
          <Text variant="meta" color={colors.inkMuted}>
            {description}
          </Text>
        ) : null}
      </View>
      <View style={styles.hit}>
        <Animated.View testID="switch-track" style={[styles.track, { backgroundColor }]}>
          <Animated.View
            testID="switch-knob"
            style={[styles.knob, { transform: [{ translateX }] }]}
          />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const SLIDE_EASING = Easing.bezier(...motion.slide.easing);
const TRACK_WIDTH = 44;
const TRACK_PADDING = 3;
const KNOB = 20;
/** From the off end of the track to the on end: 44 − 2·3 − 20. */
const KNOB_TRAVEL = TRACK_WIDTH - 2 * TRACK_PADDING - KNOB;

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s + 4,
    paddingVertical: space.xs,
  },
  rule: { borderTopWidth: 1, borderTopColor: colors.surfaceMuted },
  off: { opacity: 0.5 },
  label: { flex: 1, gap: 2 },
  title: { fontFamily: font.semibold },
  hit: { width: 56, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_WIDTH, height: 26, borderRadius: 999, padding: TRACK_PADDING },
  // the one shadow a segment may have (shadow-segment: 0 1px 2px ink/8%)
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: 999,
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(17, 20, 24, 0.08)',
  },
});
