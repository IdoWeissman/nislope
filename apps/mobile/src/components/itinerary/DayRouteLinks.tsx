import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useMessages } from '../../lib/language';
import type { dayRoute } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { ExternalIcon, PinIcon } from '../Icons';
import { Text } from '../Text';

/**
 * The day's stops as a route in Google Maps (rules §2 · 03 Directions for the day): one row, or one
 * per part on a day with more stops than Google Maps takes at once.
 */
export function DayRouteLinks({
  route,
  out,
  today,
}: {
  route: NonNullable<ReturnType<typeof dayRoute>>;
  /** Shown stops the viewer is out of: not on their route. */
  out: number;
  today: boolean;
}) {
  const t = useMessages().itinerary.route;
  const title = today ? t.rest : t.day;
  const about = [
    t.stops(route.stops),
    route.withoutPlace > 0 && t.withoutPlace(route.withoutPlace),
    out > 0 && t.out(out),
  ];
  const many = route.parts.length > 1;
  return (
    <View style={styles.box}>
      {route.parts.map((part, i) => {
        const name = many ? t.part(title, i + 1, route.parts.length) : title;
        const detail = [many && t.to(`\u2068${part.to}\u2069`), ...(i === 0 ? about : [])]
          .filter(Boolean)
          .join(' · ');
        return (
          <Pressable
            key={part.url}
            accessibilityRole="link"
            accessibilityLabel={`${name}, ${detail}`}
            onPress={() => void Linking.openURL(part.url)}
            style={({ pressed }) => [
              styles.row,
              i > 0 && styles.divided,
              pressed && { opacity: 0.7 },
            ]}
          >
            <PinIcon size={18} color={colors.accentStrong} />
            <View style={{ flex: 1 }}>
              <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
                {name}
              </Text>
              <Text variant="meta" color={colors.inkSecondary}>
                {detail}
              </Text>
            </View>
            <ExternalIcon size={16} color={colors.accentStrong} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: space.m,
    marginBottom: space.s,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
});
