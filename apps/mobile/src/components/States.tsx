import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radius, space } from '../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';
import { useMessages } from '../lib/language';

/** A skeleton block in the shape of what's coming (rules §1.8): no full-screen spinners. */
export function Skeleton({
  style,
  tone = colors.surfaceMuted,
}: {
  style?: ViewStyle;
  tone?: string;
}) {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      aria-hidden
      testID="skeleton"
      style={[{ backgroundColor: tone, borderRadius: radius.control, opacity: pulse }, style]}
    />
  );
}

/** Empty: a dashed block with one line and the next step. */
export function EmptyBlock({
  message,
  action,
}: {
  message: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.empty}>
      <Text color={colors.inkSecondary} style={styles.center}>
        {message}
      </Text>
      {action && <Button variant="secondary" label={action.label} onPress={action.onPress} />}
    </View>
  );
}

/** Error: said where it happened, with a way to try again. */
export function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useMessages();
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Text color={colors.attentionInk} variant="strong">
        {message}
      </Text>
      <Button
        variant="secondary"
        label={t.common.tryAgain}
        onPress={onRetry}
        style={styles.start}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
    borderRadius: radius.card,
    padding: space.l,
    gap: space.m,
    alignItems: 'center',
  },
  error: {
    backgroundColor: colors.attention,
    borderRadius: radius.card,
    padding: space.m,
    gap: space.m,
  },
  center: { textAlign: 'center' },
  start: { alignSelf: 'flex-start' },
});
