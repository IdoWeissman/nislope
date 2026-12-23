import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { addMonths, localToday, longDate, monthGrid, monthOf, monthTitle } from '../lib/calendar';
import { colors, font, lineHeight, radius, space, TOUCH } from '../theme/tokens';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { useMessages } from '../lib/language';
import { intlLocale } from '../../../web/src/lib/i18n/locale';

/** Sunday first: 2023-01-01 was a Sunday. "S M T…" or "א׳ ב׳ ג׳…", and the full names for screen readers. */
const weekdays = (style: 'narrow' | 'long') =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(intlLocale(), { weekday: style, timeZone: 'UTC' }).format(
      new Date(Date.UTC(2023, 0, 1 + i)),
    ),
  );

/**
 * The phone's date field (rules §1.5 Date field): a labelled 48px trigger, "Fri, Nov 20, 2026"
 * with a calendar icon, that opens a month calendar in a sheet. 44px day cells, the chosen day
 * filled `sign`, today bold and underlined, days before `min` disabled; Today in the footer.
 * Plain React Native, no native date picker. `error` gives it the error look with the message.
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  error,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  error?: string | null;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const sh = useMessages().shell;
  const shown = value ? longDate(value) : (placeholder ?? sh.chooseDate);
  return (
    <View style={styles.wrap}>
      <Text variant="strong">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sh.changeField(label, value ? shown : sh.notSetInline)}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          !!error && styles.invalid,
          pressed && { borderColor: colors.accent },
        ]}
      >
        <Text numberOfLines={1} color={value ? colors.ink : colors.inkMuted} style={{ flex: 1 }}>
          {shown}
        </Text>
        <CalendarIcon size={18} color={colors.inkSecondary} />
      </Pressable>
      {error && (
        <Text variant="meta" color={colors.negativeInk}>
          {error}
        </Text>
      )}
      {open && (
        <CalendarSheet
          title={label}
          value={value}
          min={min}
          onPick={(d) => {
            onChange(d);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </View>
  );
}

function CalendarSheet({
  title,
  value,
  min,
  onPick,
  onClose,
}: {
  title: string;
  value: string;
  min?: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const today = localToday();
  const sh = useMessages().shell;
  // Opens on the chosen day's month, else the earliest allowed one, else this month.
  const [shown, setShown] = useState(() => monthOf(value || (min && min > today ? min : today)));
  const earliest = min ? monthOf(min) : null;
  const atEarliest =
    !!earliest && shown.year * 12 + shown.month <= earliest.year * 12 + earliest.month;
  const todayAllowed = !min || today >= min;

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={!todayAllowed}
          onPress={() => onPick(today)}
          style={styles.todayBtn}
        >
          <Text variant="strong" color={todayAllowed ? colors.accentStrong : colors.inkMuted}>
            {sh.today}
          </Text>
        </Pressable>
      }
    >
      <View style={styles.monthRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sh.previousMonth}
          disabled={atEarliest}
          onPress={() => setShown((m) => addMonths(m, -1))}
          style={styles.navBtn}
        >
          <ChevronLeftIcon size={20} color={atEarliest ? colors.border : colors.ink} />
        </Pressable>
        <Text variant="strong" accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthTitle(shown.year, shown.month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sh.nextMonth}
          onPress={() => setShown((m) => addMonths(m, 1))}
          style={styles.navBtn}
        >
          <ChevronRightIcon size={20} color={colors.ink} />
        </Pressable>
      </View>
      <View style={styles.month}>
        <View
          style={styles.week}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {weekdays('narrow').map((d, i) => (
            <Text key={i} variant="meta" color={colors.inkMuted} style={styles.weekday}>
              {d}
            </Text>
          ))}
        </View>
        {monthGrid(shown.year, shown.month).map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((day, i) => {
              if (!day) return <View key={i} style={styles.cell} />;
              const disabled = !!min && day < min;
              const selected = day === value;
              const isToday = day === today;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={isToday ? sh.dayToday(longDate(day)) : longDate(day)}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => onPick(day)}
                  style={({ pressed }) => [
                    styles.cell,
                    selected && styles.selected,
                    pressed && !selected && { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Text
                    color={selected ? colors.surface : disabled ? colors.inkMuted : colors.ink}
                    style={[
                      isToday && { fontFamily: font.bold, textDecorationLine: 'underline' },
                      disabled && { opacity: 0.5 },
                    ]}
                  >
                    {Number(day.slice(8))}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

/** The weekday letters' row: a meta line with 4px above and below. */
const WEEKDAYS = lineHeight.meta + 2 * space.xs;

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: 14,
    paddingRight: 12,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.negative },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  // As tall as six weeks, so the month arrows stay put from month to month.
  month: { gap: space.xs, minHeight: 6 * TOUCH + 6 * space.xs + WEEKDAYS },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: space.xs },
  cell: {
    flex: 1,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  selected: { backgroundColor: colors.sign },
  todayBtn: { minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
