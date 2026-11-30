import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, space } from '../theme/tokens';
import { Text } from './Text';

/**
 * The phone tab bar (rules §1.4): white, five sections; the active tab is sign blue, weight 700,
 * with a 4px yellow bar along its top edge. A red dot marks a section that needs attention.
 */
export function TabBar({
  state,
  descriptors,
  navigateToTab,
  attention,
}: BottomTabBarProps & { attention: Record<string, string | undefined> }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 22) - 14 }]}
    >
      {state.routes.map((route, index) => {
        const options = descriptors[route.key]!.options;
        const label = typeof options.title === 'string' ? options.title : route.name;
        const on = state.index === index;
        const note = attention[route.name];
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={note ? `${label}, ${note}` : label}
            onPress={() => {
              if (!on) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            <View style={[styles.bar4, on && { backgroundColor: colors.signal }]} />
            <View style={styles.labelRow}>
              <Text
                variant="label"
                numberOfLines={1}
                color={on ? colors.sign : colors.inkMuted}
                style={{ letterSpacing: 0, fontFamily: on ? font.bold : font.semibold }}
              >
                {label}
              </Text>
              {note && <View style={styles.dot} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, minHeight: 56, alignItems: 'center' },
  bar4: { alignSelf: 'stretch', height: 4, marginHorizontal: space.s, borderRadius: 2 },
  labelRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.negative,
    borderWidth: 2,
    borderColor: colors.surface,
  },
});
