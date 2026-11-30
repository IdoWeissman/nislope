import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, radius } from '../theme/tokens';
import { Text } from './Text';

/** Segmented control (rules §1.5): muted track, 44px segments, the chosen one white and lifted. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.track}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && styles.on]}
          >
            <Text
              variant="ui"
              color={on ? colors.ink : colors.inkSecondary}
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
    boxShadow: '0 1px 2px rgba(17, 20, 24, 0.08)',
  },
});
