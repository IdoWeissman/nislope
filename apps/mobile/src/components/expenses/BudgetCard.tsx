import { Pressable, StyleSheet, View } from 'react-native';
import { formatMoney, toNumber } from '../../lib/format';
import { inHome, type HomeRate } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { PencilIcon } from '../Icons';
import { Text } from '../Text';
import { useMessages } from '../../lib/language';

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
  const m = useMessages().expenses;
  const b = m.budget;
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {b[personal ? 'personal' : 'group'].title}
        </Text>
        {onEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={b[personal ? 'personal' : 'group'].change}
            onPress={onEdit}
            style={styles.editBtn}
          >
            <PencilIcon size={16} color={colors.accentStrong} />
            <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
              {b.edit}
            </Text>
          </Pressable>
        )}
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="headline" color={over ? colors.negativeInk : colors.ink} numberOfLines={1}>
          {over
            ? b.over(formatMoney(Math.abs(toNumber(budget.remaining)), currency))
            : b.left(money(budget.remaining))}
        </Text>
        <Text variant="meta" color={colors.inkSecondary}>
          {b.spentOf(money(budget.spent), money(budget.total))}
          {inHome(budget.remaining.replace(/^-/, ''), home)
            ? ` · ${(over ? b.homeOver : b.homeLeft)(inHome(budget.remaining.replace(/^-/, ''), home)!)}`
            : ''}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={b.spentLabel}
        accessibilityValue={{
          min: 0,
          max: total,
          now: Math.min(spent, total),
          text: b.ofTotal(money(budget.spent), money(budget.total)),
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
            accessibilityLabel={m.app.leftTodayLabel(
              formatMoney(leftToday, currency, leftToday < 0),
              money(budget.perDay),
              budget.daysLeft,
            )}
            style={[
              styles.today,
              { backgroundColor: leftToday < 0 ? colors.bg : colors.moneyTint },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="ui" style={styles.semibold}>
                {b.leftToday}
              </Text>
              <Text variant="meta" color={colors.inkSecondary}>
                {b.perDayFor(money(budget.perDay), budget.daysLeft)}
                {budget.leftToday !== null && inHome(budget.leftToday, home)
                  ? ` · ${b.homeToday(inHome(budget.leftToday, home, leftToday! < 0)!)}`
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
            {b.perDay(money(budget.perDay))} {b.forTheTrip(budget.daysLeft)}
          </Text>
        ))}
      {budget.daysLeft === 0 && (
        <Text variant="meta" color={colors.inkMuted}>
          {b.ended}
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
