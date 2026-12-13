import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, space, TOUCH } from '../theme/tokens';
import { Text } from './Text';

/**
 * A setting that is on or off (rules §2 · 12 on a phone): the title and its muted line, then the
 * web's 44×26 track in a 56×44 hit area. The whole row toggles it, and reads as one switch.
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
        <View style={[styles.track, value ? styles.trackOn : styles.trackOff]}>
          <View style={styles.knob} />
        </View>
      </View>
    </Pressable>
  );
}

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
  track: { width: 44, height: 26, borderRadius: 999, padding: 3, flexDirection: 'row' },
  trackOn: { backgroundColor: colors.accent, justifyContent: 'flex-end' },
  trackOff: { backgroundColor: colors.borderInput, justifyContent: 'flex-start' },
  // the one shadow a segment may have (shadow-segment: 0 1px 2px ink/8%)
  knob: {
    width: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(17, 20, 24, 0.08)',
  },
});
