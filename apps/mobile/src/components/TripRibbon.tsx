import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatDayShort } from '../lib/format';
import { useMessages } from '../lib/language';
import { colors, font, radius, space } from '../theme/tokens';
import { Text } from './Text';

const MAX_MARKS = 6;

export interface RibbonDay {
  id: string;
  date: string;
  position: number;
  /** Bookings and plans in time order: a booking is a solid mark, a plan an outlined one. */
  marks: ('booking' | 'plan')[];
}

/**
 * The trip ribbon as the day picker (rules §2 · 03, M1–M4): one cell per day with "Day N" (or
 * Today), the short date and its marks. Tabs: only the chosen day is selected; the track scrolls
 * sideways when the days don't fit, keeping the chosen one in view.
 */
export function TripRibbon({
  days,
  selected,
  today,
  onPick,
}: {
  days: RibbonDay[];
  selected: string | undefined;
  today: string;
  onPick: (dayId: string) => void;
}) {
  const o = useMessages().overview;
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, { x: number; width: number }>());
  const width = useRef(0);

  useEffect(() => {
    const cell = selected ? offsets.current.get(selected) : undefined;
    if (cell && width.current)
      track.current?.scrollTo({
        x: Math.max(0, cell.x - (width.current - cell.width) / 2),
        animated: true,
      });
  }, [selected]);

  return (
    <ScrollView
      ref={track}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      contentContainerStyle={styles.track}
      accessibilityRole="tablist"
      accessibilityLabel={o.app.tripDays}
    >
      {days.map((d) => {
        const on = d.id === selected;
        const isToday = d.date.slice(0, 10) === today;
        const plans = d.marks.filter((m) => m === 'plan').length;
        const bookings = d.marks.length - plans;
        return (
          <Pressable
            key={d.id}
            onLayout={(e) => offsets.current.set(d.id, e.nativeEvent.layout)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.app.ribbonDay(
              d.position + 1,
              formatDayShort(d.date),
              isToday,
              bookings,
              plans,
            )}
            onPress={() => onPick(d.id)}
            style={[styles.cell, on ? styles.on : styles.off]}
          >
            <Text
              variant="label"
              color={isToday ? colors.accentStrong : colors.inkMuted}
              style={{ letterSpacing: 0, fontFamily: isToday ? font.bold : font.semibold }}
            >
              {isToday ? o.today : o.app.dayShort(d.position + 1)}
            </Text>
            <Text variant="ui" style={{ fontFamily: font.bold }}>
              {formatDayShort(d.date)}
            </Text>
            <View style={styles.marks}>
              {d.marks.length === 0 ? (
                <View style={[styles.mark, { backgroundColor: colors.borderInput }]} />
              ) : (
                d.marks
                  .slice(0, MAX_MARKS)
                  .map((m, i) => (
                    <View
                      key={i}
                      style={[styles.mark, m === 'booking' ? styles.booking : styles.plan]}
                    />
                  ))
              )}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.card,
    padding: 4,
    gap: 2,
    flexGrow: 1,
  },
  cell: {
    minWidth: 56,
    flexGrow: 1,
    minHeight: 44,
    borderRadius: radius.control,
    alignItems: 'flex-start',
    paddingHorizontal: space.s,
    paddingVertical: space.s,
    gap: 4,
  },
  on: { backgroundColor: colors.surface, boxShadow: '0 1px 2px rgba(16, 25, 27, 0.08)' },
  // days not chosen: a lighter white wash, legible, never "disabled" grey
  off: { backgroundColor: 'rgba(255, 255, 255, 0.55)' },
  marks: { flexDirection: 'row', gap: 2, height: 6 },
  mark: { width: 12, height: 6, borderRadius: 3 },
  booking: { backgroundColor: colors.sign },
  plan: { borderWidth: 1.5, borderColor: colors.accent, backgroundColor: colors.surface },
});
