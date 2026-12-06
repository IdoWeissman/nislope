import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, scale } from '../theme/tokens';
import { BulbIcon, CalendarIcon, HomeIcon, SuitcaseIcon, WalletIcon } from './Icons';
import { Text } from './Text';

/**
 * Tab labels grow less than body text (the icon carries the meaning), and shrink back to fit when
 * five of them don't fit side by side (a 390dp phone at the larger font sizes).
 */
const TAB_LABEL_MAX_SCALE = 1.2;

/** The same icon per section as the web's phone tab bar (TripLayout SECTIONS). */
const ICONS: Record<string, ComponentType<{ size?: number; color: string }>> = {
  overview: HomeIcon,
  itinerary: CalendarIcon,
  bookings: SuitcaseIcon,
  proposals: BulbIcon,
  expenses: WalletIcon,
};

/**
 * The phone tab bar (rules §1.4), matching the web's: white, five sections, a 22px icon over a
 * 12px label. The active tab is sign blue, weight 700, with a 4px yellow bar along its top edge;
 * a red dot by the icon marks a section that needs attention.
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
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 22) }]}
    >
      {state.routes.map((route, index) => {
        // Only the five sections are tabs; Members opens from the header.
        if (!ICONS[route.name]) return null;
        const options = descriptors[route.key]!.options;
        const label = typeof options.title === 'string' ? options.title : route.name;
        const on = state.index === index;
        const note = attention[route.name];
        const TabIcon = ICONS[route.name];
        const color = on ? colors.sign : colors.inkMuted;
        return (
          <Pressable
            key={route.key}
            testID={`tab-${route.name}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={note ? `${label}, ${note}` : label}
            onPress={() => {
              if (!on) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            {on && <View style={styles.youAreHere} />}
            {TabIcon && <TabIcon size={22} color={color} />}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={TAB_LABEL_MAX_SCALE}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              color={color}
              style={[styles.label, { fontFamily: on ? font.bold : font.medium }]}
            >
              {label}
            </Text>
            {note && <View style={styles.dot} />}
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
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 6,
  },
  // the tab's full width, so a label too long for it shrinks instead of cutting off
  label: { alignSelf: 'stretch', textAlign: 'center', fontSize: scale.label },
  // the you-are-here bar: inset 22% each side, rounded underneath
  youAreHere: {
    position: 'absolute',
    top: 0,
    left: '22%',
    right: '22%',
    height: 4,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: colors.signal,
  },
  dot: {
    position: 'absolute',
    top: 6,
    right: '26%',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.negative,
    borderWidth: 2,
    borderColor: colors.surface,
  },
});
