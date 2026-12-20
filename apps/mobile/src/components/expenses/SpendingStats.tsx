import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import {
  averageBasis,
  budgetPerDayLine,
  categoryLabel,
  leftOutNote,
  notInAverageNote,
  statsSummary,
  type NotInAverage,
} from '../../lib/shared';
import { useStatsOpen } from '../../lib/statsSection';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { colors, font, motion, radius, space, TOUCH } from '../../theme/tokens';
import { ChevronDownIcon } from '../Icons';
import { DayChart, type DaysFigures } from './DayChart';
import { Text } from '../Text';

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
  startOpen = false,
}: {
  stats: StatsFigures;
  currency: string;
  /** The list's category filter ('' for all). */
  category: string;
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
  startOpen?: boolean;
}) {
  const [open, toggle] = useStatsOpen(startOpen);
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

  const top = stats.byCategory[0];
  if (!top) return null;
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const largest = Math.max(1, toNumber(top.amount));
  const summary = statsSummary(stats, currency, mine, leftToday);
  const leftOut = leftOutNote(stats.leftOut, currency);
  const chosen = category ? categoryLabel(category) : '';
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });

  return (
    <View style={styles.card}>
      <Pressable
        testID="spending-stats"
        accessibilityRole="button"
        accessibilityLabel={`Spending stats. ${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={styles.head}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" accessibilityRole="header">
            Spending stats
          </Text>
          <Text variant="meta" color={colors.inkMuted}>
            {summary}
          </Text>
        </View>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <ChevronDownIcon size={20} color={colors.inkMuted} />
        </Animated.View>
      </Pressable>
      {open && (
        <Animated.View style={[styles.body, { opacity: fade }]}>
          {stats.averagePerDay !== null && (
            <AveragePerDay stats={stats} currency={currency} mine={mine} />
          )}
          <Text variant="label" color={colors.inkMuted}>
            BY CATEGORY
          </Text>
          <View>
            {stats.byCategory.map((c) => {
              const active = category === c.category;
              const label = categoryLabel(c.category);
              return (
                <Pressable
                  key={c.category}
                  testID={`stats-category-${c.category}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${label}, ${money(c.amount)}, ${c.percent}% of spending`}
                  accessibilityHint={
                    active ? 'Shows every expense again' : `Shows only ${label} expenses`
                  }
                  accessibilityState={{ selected: active }}
                  onPress={() => onCategory(active ? '' : c.category)}
                  style={[styles.row, active && { backgroundColor: colors.moneyTint }]}
                >
                  <View style={styles.rowText}>
                    <Text
                      variant="ui"
                      numberOfLines={1}
                      style={[{ flex: 1 }, active ? styles.bold : styles.semibold]}
                    >
                      {label}
                    </Text>
                    <Text variant="ui" numberOfLines={1} style={styles.bold}>
                      {money(c.amount)}
                    </Text>
                    <Text variant="meta" color={colors.inkMuted} style={styles.percent}>
                      {c.percent}%
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${(toNumber(c.amount) / largest) * 100}%` as const },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
          {chosen ? (
            <View testID="stats-category-result" style={styles.result}>
              {/* The sentence alone is announced; its button sits beside it. */}
              <Text
                variant="meta"
                color={colors.inkSecondary}
                accessibilityLiveRegion="polite"
                style={{ flexShrink: 1 }}
              >
                {matching === 0
                  ? `Your search or filters hide every ${chosen} expense`
                  : `${matching} ${chosen} ${matching === 1 ? 'expense' : 'expenses'} in the list below`}
              </Text>
              {matching > 0 && onShowList && <LinkButton label="Show them" onPress={onShowList} />}
              {matching === 0 && onClearFilters && (
                <LinkButton label="Clear search and filters" onPress={onClearFilters} />
              )}
            </View>
          ) : (
            <Text variant="meta" color={colors.inkMuted}>
              Tap a category to show only its expenses.
            </Text>
          )}
          {leftOut && (
            <Text variant="meta" color={colors.inkSecondary}>
              {leftOut}
            </Text>
          )}
          <View testID="spending-by-day" style={{ marginTop: space.s }}>
            <DayChart stats={stats} currency={currency} mine={mine} leftToday={leftToday} />
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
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
  const average = formatMoney(toNumber(stats.averagePerDay), currency);
  const plan = budgetPerDayLine(stats.budgetPerDay, currency, mine);
  const basis = averageBasis(stats);
  const notCounted = notInAverageNote(stats.notInAverage, currency);
  return (
    <View
      testID="stats-average"
      accessible
      accessibilityLabel={[`Average per day: ${average}`, basis, notCounted, plan]
        .filter(Boolean)
        .join('. ')}
      style={styles.average}
    >
      <Text variant="label" color={colors.inkMuted}>
        AVERAGE PER DAY
      </Text>
      <Text variant="title">{average}</Text>
      <Text variant="meta" color={colors.inkMuted}>
        {basis}
      </Text>
      {notCounted && (
        <Text variant="meta" color={colors.inkMuted}>
          {notCounted}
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
  rowText: { flexDirection: 'row', alignItems: 'baseline', gap: space.s },
  percent: { minWidth: 36, textAlign: 'right' },
  track: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  // Neutral: in the day chart solid green means "in the budget", and a category mixes both.
  fill: { height: 8, borderRadius: 999, backgroundColor: colors.inkSecondary },
  result: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s },
  show: { minHeight: TOUCH, justifyContent: 'center' },
});
