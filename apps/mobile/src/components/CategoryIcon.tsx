import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CATEGORY_ICON_PATHS, type CategoryIconName } from '../../../web/src/lib/categoryIcons';
import type { CategoryColor } from '../gql/graphql';
import { categoryLook, type TripCategory } from '../lib/shared';
import { colors, radius } from '../theme/tokens';

/** Each category colour (`ink`: the icon, dot and bar) and the tint behind its icon. */
export const CATEGORY_COLOR: Record<CategoryColor, { ink: string; tint: string }> = {
  ORANGE: { ink: colors.catOrange, tint: colors.catOrangeTint },
  PINK: { ink: colors.catPink, tint: colors.catPinkTint },
  PLUM: { ink: colors.catPlum, tint: colors.catPlumTint },
  INDIGO: { ink: colors.catIndigo, tint: colors.catIndigoTint },
  CYAN: { ink: colors.catCyan, tint: colors.catCyanTint },
  OLIVE: { ink: colors.catOlive, tint: colors.catOliveTint },
  BROWN: { ink: colors.catBrown, tint: colors.catBrownTint },
  SLATE: { ink: colors.catSlate, tint: colors.catSlateTint },
};

/** A category's icon, drawn from the web's paths. Decorative: its name is always beside it. */
export function CategoryIcon({
  icon,
  color,
  size = 18,
}: {
  icon: CategoryIconName;
  color: string;
  size?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      // three dots are nothing but their stroke
      strokeWidth={icon === 'MORE' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {CATEGORY_ICON_PATHS[icon].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

const SIZES = { sm: [24, 14], md: [36, 18], lg: [48, 24] } as const;

/** The icon on its colour's tint (rules §2 · 05 · Categories). `sm` 24px, `md` 36px, `lg` 48px. */
export function CategoryTile({
  look,
  size = 'md',
}: {
  look: { icon: CategoryIconName; color: CategoryColor };
  size?: keyof typeof SIZES;
}) {
  const [box, icon] = SIZES[size];
  const { ink, tint } = CATEGORY_COLOR[look.color];
  return (
    <View style={[styles.tile, { width: box, height: box, backgroundColor: tint }]}>
      <CategoryIcon icon={look.icon} color={ink} size={icon} />
    </View>
  );
}

/** How a category value looks in the lists and filters; recorded payments wear a banknote. */
export const expenseLook = (category: string, own: readonly TripCategory[]) =>
  category === 'Settlement'
    ? ({ icon: 'PAYMENT', color: 'SLATE' } as const)
    : categoryLook(category, own);

const styles = StyleSheet.create({
  tile: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
