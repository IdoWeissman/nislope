import { Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import { inHome, type HomeRate } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { PencilIcon } from '../Icons';
import { Text } from '../Text';

/** A budget as the API sends it (`BudgetStatus`): decimal strings, never added up here. */
export interface BudgetFigures {
  total: string;
  spent: string;
  remaining: string;
  daysLeft: number;
  perDay: string | null;
  leftToday: string | null;
}

/**
 * The budget card (rules M1–M4 · Budget, §2 · 05 · Budget): what's left (or how far over), what's
 * been spent of the budget as a bar, then today's share while the trip is on, or the daily share
 * before it. Editors get **Edit**. `personal` is the viewer's own budget on Mine (§2 · 05 ·
 * Personal budget), which they can always change.
 */
export function BudgetCard({
  budget,
  currency,
  home,
  onEdit,
  personal = false,
}: {
  budget: BudgetFigures;
  currency: string;
  home: HomeRate | null;
  onEdit?: () => void;
  personal?: boolean;
}) {
  const money = (decimal: string, signed = false) =>
    formatMoney(toNumber(decimal), currency, signed);
  const total = toNumber(budget.total);
  const spent = toNumber(budget.spent);
  const over = toNumber(budget.remaining) < 0;
  const leftToday = budget.leftToday === null ? null : toNumber(budget.leftToday);
  const filled = `${Math.min(100, total ? Math.round((spent / total) * 100) : 100)}%` as const;
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {personal ? 'My budget' : 'Budget'}
        </Text>
        {onEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={personal ? 'Change my budget' : 'Change the budget'}
            onPress={onEdit}
            style={styles.editBtn}
          >
            <PencilIcon size={16} color={colors.accentStrong} />
            <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
              Edit
            </Text>
          </Pressable>
        )}
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="headline" color={over ? colors.negativeInk : colors.ink} numberOfLines={1}>
          {over
            ? `${formatMoney(Math.abs(toNumber(budget.remaining)), currency)} over budget`
            : `${money(budget.remaining)} left`}
        </Text>
        <Text variant="meta" color={colors.inkSecondary}>
          {money(budget.spent)} spent of {money(budget.total)}
          {inHome(budget.remaining.replace(/^-/, ''), home)
            ? ` · ${inHome(budget.remaining.replace(/^-/, ''), home)} ${over ? 'over' : 'left'}`
            : ''}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Budget spent"
        accessibilityValue={{
          min: 0,
          max: total,
          now: Math.min(spent, total),
          text: `${money(budget.spent)} of ${money(budget.total)}`,
        }}
        style={styles.track}
      >
        <View
          style={[
            styles.fill,
            { width: filled, backgroundColor: over ? colors.negative : colors.money },
          ]}
        />
      </View>
      {budget.perDay !== null &&
        (leftToday !== null ? (
          <View
            accessible
            accessibilityLabel={`Left today, ${formatMoney(leftToday, currency, leftToday < 0)}. ${money(budget.perDay)} a day for the ${days(budget.daysLeft)} left`}
            style={[
              styles.today,
              { backgroundColor: leftToday < 0 ? colors.bg : colors.moneyTint },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="ui" style={styles.semibold}>
                Left today
              </Text>
              <Text variant="meta" color={colors.inkSecondary}>
                {money(budget.perDay)} a day for the {days(budget.daysLeft)} left
                {budget.leftToday !== null && inHome(budget.leftToday, home)
                  ? ` · ${inHome(budget.leftToday, home, leftToday! < 0)} today`
                  : ''}
              </Text>
            </View>
            <Text
              variant="strong"
              numberOfLines={1}
              color={leftToday < 0 ? colors.negativeInk : colors.money}
            >
              {formatMoney(leftToday, currency, leftToday < 0)}
            </Text>
          </View>
        ) : (
          <Text variant="ui" color={colors.inkSecondary}>
            {money(budget.perDay)} a day for the {days(budget.daysLeft)} of the trip
          </Text>
        ))}
      {budget.daysLeft === 0 && (
        <Text variant="meta" color={colors.inkMuted}>
          The trip has ended.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  card: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  editBtn: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.s,
    marginVertical: -space.s,
    marginRight: -space.s,
  },
  track: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  fill: { height: 10, borderRadius: 999 },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s + 4,
    padding: space.m - 4,
    borderRadius: radius.card,
  },
});
