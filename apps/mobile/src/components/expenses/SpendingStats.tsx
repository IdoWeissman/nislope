import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import {
  averageNote,
  budgetPerDayLine,
  categoryLabel,
  categoryLook,
  firstFew,
  leftOutNote,
  statsSummary,
  type NotInAverage,
  type TripCategory,
} from '../../lib/shared';
import { useStatsOpen } from '../../lib/statsSection';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, font, motion, radius, space, TOUCH } from '../../theme/tokens';
import { CATEGORY_COLOR, CategoryTile } from '../CategoryIcon';
import { ChevronDownIcon } from '../Icons';
import { DayChart, type DaysFigures } from './DayChart';
import { Text } from '../Text';
import { useMessages } from '../../lib/language';

/** How many categories show before "Show more", as on the web. */
const BARS = 6;

const SLIDE_EASING = Easing.bezier(...motion.slide.easing);

/** A tab's stats as the API sends them (`SpendingStats`): decimal strings, never added up here. */
export interface StatsFigures extends DaysFigures {
  total: string;
  /** How much of `total` is left out of the budget. */
  leftOut: string;
  byCategory: { category: string; amount: string; percent: number }[];
  /** Average per day so far (counted spending on trip days); null before the trip. */
  averagePerDay: string | null;
  /** Budget spending the average leaves out (before the trip, later days, after it). */
  notInAverage: NotInAverage;
}

/**
 * Spending stats (rules §2 · 05 · Spending stats, App Expenses): where the tab's money went.
 * Collapsed it gives the pace while the trip is on (else the top category); open, a bar per
 * category that filters the list below and says what it shows, Average per day beside the budget per day,
 * and the day chart. Open or closed is remembered on this phone; `startOpen` (a link's
 * `?stats=open`) opens it without changing that. The chevron turns and the body fades in on
 * `motion.slide`, at once under reduced motion. Left out when the tab has no spending.
 */
export function SpendingStats({
  stats,
  currency,
  category,
  onCategory,
  matching = 0,
  onShowList,
  onClearFilters,
  mine = false,
  leftToday = null,
  todayShare = null,
  listFiltered = false,
  categories = [],
  startOpen = false,
}: {
  stats: StatsFigures;
  currency: string;
  /** The list's category filter ('' for all). */
  category: string;
  /** The trip's own categories, for their icons and colours. */
  categories?: readonly TripCategory[];
  onCategory: (category: string) => void;
  /** How many expenses the list shows for the chosen category. */
  matching?: number;
  /** Scroll the list into view (after choosing a category). */
  onShowList?: () => void;
  /** Clear the list's search and other filters, keeping the category. */
  onClearFilters?: () => void;
  /** The Mine tab: the budget and plan are the viewer's own. */
  mine?: boolean;
  /** The tab's Left today from its budget (the Budget card's verdict), repeated here; null without one. */
  leftToday?: string | null;
  /** The Budget card's daily share of what's left (its "€X a day for the N days left"). */
  todayShare?: string | null;
  /** The list is searched or filtered (the stats still count every expense). */
  listFiltered?: boolean;
  startOpen?: boolean;
}) {
  const [open, toggle] = useStatsOpen(startOpen);
  const [allBars, setAllBars] = useState(false);
  const reduceMotion = useReduceMotion();
  const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
  const [fade] = useState(() => new Animated.Value(1));
  const shown = useRef(open);
  useEffect(() => {
    if (shown.current === open) return;
    shown.current = open;
    if (reduceMotion.current) {
      turn.setValue(open ? 1 : 0);
      return;
    }
    const timing = { duration: motion.slide.duration, easing: SLIDE_EASING, useNativeDriver: true };
    if (open) fade.setValue(0);
    Animated.parallel([
      Animated.timing(turn, { ...timing, toValue: open ? 1 : 0 }),
      Animated.timing(fade, { ...timing, toValue: 1 }),
    ]).start();
  }, [open, turn, fade, reduceMotion]);

  const s = useMessages().expenses.stats;
  const a = useMessages().expenses.app;
  const top = stats.byCategory[0];
  if (!top) return null;
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const { first, more } = firstFew(stats.byCategory, BARS, (c) => c.category === category);
  const largest = Math.max(1, toNumber(top.amount));
  const summary = statsSummary(stats, currency, leftToday);
  const summaryText = [summary.verdict, summary.text].filter(Boolean).join(' · ');
  const leftOut = leftOutNote(stats.leftOut, stats.total, currency);
  const chosen = category ? categoryLabel(category) : '';
  const tripOn = stats.byDay.some((d) => d.day === stats.today);
  const byDay = (
    <View
      style={{ gap: space.s, marginTop: tripOn ? 0 : space.s, marginBottom: tripOn ? space.s : 0 }}
    >
      <View testID="spending-by-day">
        <DayChart stats={stats} currency={currency} leftToday={leftToday} todayShare={todayShare} />
      </View>
      {leftOut && (
        <Text variant="meta" color={colors.inkSecondary}>
          {leftOut}
        </Text>
      )}
    </View>
  );
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });

  return (
    <View style={styles.card}>
      <Pressable
        testID="spending-stats"
        accessibilityRole="button"
        accessibilityLabel={a.statsLabel(summaryText)}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={styles.head}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" accessibilityRole="header">
            {s.title}
          </Text>
          {/* Left today leads: the one verdict on the budget, the pace after it. */}
          <Text testID="stats-summary" variant="meta" color={colors.inkMuted}>
            {summary.verdict && (
              <Text
                variant="meta"
                color={summary.over ? colors.negativeInk : colors.ink}
                style={styles.semibold}
              >
                {summary.verdict}
              </Text>
            )}
            {summary.verdict && ' · '}
            {summary.text}
          </Text>
        </View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <ChevronDownIcon size={20} color={colors.inkMuted} />
        </Animated.View>
      </Pressable>
      {open && (
        <Animated.View style={[styles.body, { opacity: fade }]}>
          {/* While the trip is on, today's answer leads: By day comes first. */}
          {tripOn && byDay}
          {stats.averagePerDay !== null && (
            <AveragePerDay stats={stats} currency={currency} mine={mine} />
          )}
          <Text variant="label" color={colors.inkMuted}>
            {s.byCategory.toLocaleUpperCase()}
          </Text>
          <View>
            {(allBars ? stats.byCategory : first).map((c) => {
              const active = category === c.category;
              const label = categoryLabel(c.category);
              const look = categoryLook(c.category, categories);
              return (
                <Pressable
                  key={c.category}
                  testID={`stats-category-${c.category}`}
                  accessibilityRole="button"
                  accessibilityLabel={a.categoryRow(label, money(c.amount), c.percent)}
                  accessibilityHint={active ? a.showsAll : a.showsOnly(label)}
                  accessibilityState={{ selected: active }}
                  onPress={() => onCategory(active ? '' : c.category)}
                  style={[styles.row, active && { backgroundColor: colors.accentTint }]}
                >
                  <View style={styles.rowText}>
                    <CategoryTile look={look} size="sm" />
                    <Text
                      variant="ui"
                      numberOfLines={2}
                      color={active ? colors.accentDeep : undefined}
                      style={[{ flex: 1 }, active ? styles.bold : styles.semibold]}
                    >
                      {label}
                    </Text>
                    <Text variant="ui" numberOfLines={1} style={styles.bold}>
                      {money(c.amount)}
                    </Text>
                    <Text
                      variant="meta"
                      color={active ? colors.accentDeep : colors.inkMuted}
                      style={styles.percent}
                    >
                      {c.percent}%
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${(toNumber(c.amount) / largest) * 100}%` as const,
                          backgroundColor: CATEGORY_COLOR[look.color].ink,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
          {more > 0 && (
            <LinkButton
              label={allBars ? s.showFewer : s.showMore(more)}
              expanded={allBars}
              onPress={() => setAllBars(!allBars)}
            />
          )}
          {chosen ? (
            <View testID="stats-category-result" style={styles.result}>
              {/* The sentence alone is announced; its button sits beside it. */}
              <Text
                variant="meta"
                color={colors.inkSecondary}
                accessibilityLiveRegion="polite"
                style={{ flexShrink: 1 }}
              >
                {matching === 0 ? s.hideAll(chosen) : s.inList(matching, chosen)}
              </Text>
              {matching > 0 && onShowList && <LinkButton label={s.showThem} onPress={onShowList} />}
              {matching === 0 && onClearFilters && (
                <LinkButton label={s.clearAll} onPress={onClearFilters} />
              )}
            </View>
          ) : (
            <Text variant="meta" color={colors.inkMuted}>
              {a.tapCategory}
            </Text>
          )}
          {listFiltered && (
            <Text variant="meta" color={colors.inkMuted}>
              {s.countsEvery}
            </Text>
          )}
          {!tripOn && byDay}
        </Animated.View>
      )}
    </View>
  );
}

function LinkButton({
  label,
  expanded,
  onPress,
}: {
  label: string;
  /** For one that shows and hides something. */
  expanded?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      hitSlop={8}
      style={styles.show}
    >
      <Text variant="meta" color={colors.accent} style={styles.bold}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Average per day (counted spending on trip days so far) with the plan, the budget shared over
 * the trip days, under it. Two plain figures, no verdict: Left today on the budget card is the
 * one that says how the budget is doing. Not shown before the trip (the API sends null then).
 */
function AveragePerDay({
  stats,
  currency,
  mine,
}: {
  stats: StatsFigures;
  currency: string;
  mine: boolean;
}) {
  const s = useMessages().expenses.stats;
  const a = useMessages().expenses.app;
  const average = formatMoney(toNumber(stats.averagePerDay), currency);
  const plan = budgetPerDayLine(stats.budgetPerDay, currency, mine);
  const note = averageNote(stats, currency);
  return (
    <View
      testID="stats-average"
      accessible
      accessibilityLabel={[a.averageLabel(average), note.basis, note.notIn, plan]
        .filter(Boolean)
        .join('. ')}
      style={styles.average}
    >
      <Text variant="label" color={colors.inkMuted}>
        {s.averagePerDay.toLocaleUpperCase()}
      </Text>
      <Text variant="title">{average}</Text>
      <Text variant="meta" color={colors.inkMuted}>
        {note.basis}
      </Text>
      {note.notIn && (
        <Text variant="meta" color={colors.inkMuted}>
          {note.notIn}
        </Text>
      )}
      {plan && (
        <Text variant="meta" color={colors.inkSecondary}>
          {plan}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  average: { gap: 2 },
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s + 4,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  body: { gap: space.s, paddingHorizontal: space.m, paddingBottom: space.m },
  row: {
    minHeight: TOUCH,
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: space.s,
    paddingVertical: space.s - 2,
    marginHorizontal: -space.s,
    borderRadius: radius.control,
  },
  rowText: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  percent: { minWidth: 36, textAlign: 'right' },
  track: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  fill: { height: 6, borderRadius: 999 },
  result: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s },
  show: { minHeight: TOUCH, justifyContent: 'center' },
});
