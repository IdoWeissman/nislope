import type { ComponentRef, ReactNode, Ref } from 'react';
import type { Text as RNText } from 'react-native';
import { StyleSheet, View } from 'react-native';
import type { TripExpenseRowFragment } from '../../gql/graphql';
import { formatMoney, toNumber } from '../../lib/format';
import {
  filterExpenses,
  inHome,
  NO_FILTER,
  type ExpenseFilter,
  type HomeRate,
  type TripCategory,
} from '../../lib/shared';
import { colors, font, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { ExpenseFilters } from '../ExpenseFilters';
import { EmptyBlock } from '../States';
import { Text } from '../Text';
import { BudgetCard, type BudgetFigures } from './BudgetCard';
import { useMessages } from '../../lib/language';

/**
 * The Mine tab (rules §2 · 05 · Mine tab): To review first (§2 · 05 · To review), then what the
 * trip costs the viewer (personal plus their share of group), their own budget or an offer to set
 * one, its Spending stats, then their personal expenses and the shared ones they have a share in,
 * newest first. Each row is drawn by `row` (an `ExpenseRow` on Mine).
 */
export function MineList({
  expenses,
  spending,
  filter,
  onFilter,
  viewerId,
  currency,
  home,
  categories,
  headAction,
  row,
  onAdd,
  onSetBudget,
  toReview,
  onListLayout,
  listHeadRef,
  stats,
}: {
  expenses: readonly TripExpenseRowFragment[];
  /** The API's `mySpending`. */
  spending: { personal: string; groupShare: string; total: string; budget: BudgetFigures | null };
  filter: ExpenseFilter;
  onFilter: (next: ExpenseFilter) => void;
  viewerId: string;
  currency: string;
  /** Today's rate into the viewer's home currency, if they chose one. */
  home: HomeRate | null;
  /** The trip's own categories, for the filter pills' icons and colours. */
  categories: readonly TripCategory[];
  /** Beside the list's count (Categories, for editors). */
  headAction?: ReactNode;
  row: (e: TripExpenseRowFragment) => ReactNode;
  onAdd: () => void;
  onSetBudget: () => void;
  /** Captured payments waiting on this phone (`ToReview`), first on the tab. */
  toReview?: ReactNode;
  /** Where the list card sits in the scroll view, for the stats' "Show them". */
  onListLayout?: (y: number) => void;
  /** The list's heading, where "Show them" moves screen-reader focus. */
  listHeadRef?: Ref<ComponentRef<typeof RNText>>;
  /** The Mine tab's Spending stats section, right above the list (rules §2 · 05 · Spending stats). */
  stats?: ReactNode;
}) {
  const m = useMessages().expenses;
  const money = (decimal: string) => formatMoney(toNumber(decimal), currency);
  const my = spending;
  const shown = filterExpenses(expenses, filter, viewerId);
  return (
    <>
      {toReview}
      {/* What the trip costs me (rules §2 · 05 · Mine tab): personal plus my share of group. */}
      <View
        accessible
        accessibilityLabel={m.app.myTripLabel(
          money(my.total),
          money(my.personal),
          money(my.groupShare),
        )}
        style={styles.card}
      >
        <Text variant="ui" color={colors.inkMuted} style={styles.bold}>
          {m.myTrip}
        </Text>
        <Text variant="count">{money(my.total)}</Text>
        {inHome(my.total, home) && (
          <Text variant="meta" color={colors.inkMuted}>
            {inHome(my.total, home)}
          </Text>
        )}
        <View style={styles.statRow}>
          <MineStat
            label={m.personal}
            value={money(my.personal)}
            note={inHome(my.personal, home)}
          />
          <MineStat
            label={m.myShareOfGroup}
            value={money(my.groupShare)}
            note={inHome(my.groupShare, home)}
          />
        </View>
      </View>
      {my.budget ? (
        <BudgetCard
          personal
          budget={my.budget}
          currency={currency}
          home={home}
          onEdit={onSetBudget}
        />
      ) : (
        <View style={styles.card}>
          <View style={{ gap: 2 }}>
            <Text variant="title" accessibilityRole="header">
              {m.budget.personal.title}
            </Text>
            <Text variant="meta" color={colors.inkMuted}>
              {m.budget.personal.empty}
            </Text>
          </View>
          <Button
            variant="secondary"
            label={m.budget.personal.set}
            onPress={onSetBudget}
            style={{ alignSelf: 'flex-start' }}
          />
        </View>
      )}
      {stats}
      <View
        style={[styles.card, { paddingHorizontal: 0, gap: 0 }]}
        onLayout={(e) => onListLayout?.(e.nativeEvent.layout.y)}
      >
        <View style={styles.listHead}>
          <Text ref={listHeadRef} variant="title" accessibilityRole="header">
            {m.myExpenses}
          </Text>
          <View style={styles.listHeadEnd}>
            {headAction}
            <Text variant="meta" color={colors.inkMuted}>
              {m.countTotal(expenses.length)}
            </Text>
          </View>
        </View>
        {expenses.length === 0 ? (
          <View style={{ padding: space.m }}>
            <EmptyBlock
              message={m.app.emptyMine}
              action={{ label: m.addPersonal, onPress: onAdd }}
            />
          </View>
        ) : (
          <>
            <ExpenseFilters
              expenses={expenses}
              shown={shown}
              filter={filter}
              onChange={onFilter}
              viewerId={viewerId}
              currency={currency}
              mine
              categories={categories}
            />
            {shown.length === 0 && (
              <View style={{ padding: space.m, paddingTop: 0 }}>
                <EmptyBlock
                  message={m.app.noMatch}
                  action={{ label: m.clearFilters, onPress: () => onFilter(NO_FILTER) }}
                />
              </View>
            )}
            {shown.map(row)}
          </>
        )}
      </View>
    </>
  );
}

/** A figure under My trip, on the plain card (the balance block's stats are white on colour). */
function MineStat({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="meta" color={colors.inkSecondary}>
        {label}
      </Text>
      <Text variant="strong">{value}</Text>
      {note && (
        <Text variant="meta" color={colors.inkMuted}>
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  statRow: { flexDirection: 'row', gap: space.m, marginTop: space.s + 4 },
  card: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  listHeadEnd: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.m,
    paddingBottom: space.s,
  },
});
