import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { dayStrips, type StripDay } from '../lib/dayStrips';
import { colors, font, radius, space } from '../theme/tokens';
import { Text } from './Text';

/**
 * The stay and rental-car lines above a phone day's timetable, Plan-blue like the web board's
 * stay strip: "STAY  Night 3 of 5 · Casa do Largo". Each opens its booking.
 */
export function DayStrips({ tripId, day }: { tripId: string; day: StripDay | null | undefined }) {
  const strips = dayStrips(day);
  if (!strips.length) return null;
  return (
    <View style={styles.list}>
      {strips.map((s) => (
        <Pressable
          key={s.code}
          accessibilityRole="link"
          accessibilityLabel={s.label}
          onPress={() =>
            router.push({
              pathname: '/trips/[id]/bookings/[bookingId]',
              params: { id: tripId, bookingId: s.bookingId },
            })
          }
          style={({ pressed }) => [styles.strip, pressed && { opacity: 0.7 }]}
        >
          <Text variant="label" color={colors.accentStrong} style={styles.code}>
            {s.code}
          </Text>
          <Text
            variant="meta"
            color={colors.accentStrong}
            numberOfLines={2}
            style={{ flex: 1, fontFamily: font.bold }}
          >
            {s.text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.m, paddingBottom: space.s, gap: space.s },
  strip: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    borderRadius: radius.control,
    backgroundColor: colors.accentTint,
  },
  code: { letterSpacing: 0.4, minWidth: 36 },
});
