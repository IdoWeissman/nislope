import { Pressable, StyleSheet, View } from 'react-native';
import type { TripExpenseRowFragment } from '../../gql/graphql';
import { formatMoney, toNumber } from '../../lib/format';
import { shareInHome, type HomeRate, type TripCategory } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { CategoryTile, expenseLook } from '../CategoryIcon';
import { TrashIcon } from '../Icons';
import { Text } from '../Text';
import { useMessages } from '../../lib/language';
import { intlLocale } from '../../../../web/src/lib/i18n/locale';
import { categoryLabel } from '../../../../web/src/lib/expenseFilters';

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat(intlLocale(), {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));

/**
 * One expense in the Group or Mine list (rules §2 · 05, M1–M4 · Expenses): its category's icon, the
 * title, who paid, the date and category, and the amount. On Mine a shared expense shows what it cost the viewer first
 * and the full amount under it. Tapping opens the edit form when the viewer may change it.
 */
export function ExpenseRow({
  expense: e,
  mine,
  tripCurrency,
  home,
  viewerId,
  categories,
  stacked,
  canChange,
  canDelete,
  onEdit,
  onDelete,
}: {
  expense: TripExpenseRowFragment;
  /** The Mine tab's way of showing amounts. */
  mine: boolean;
  tripCurrency: string;
  home: HomeRate | null;
  viewerId: string;
  /** The trip's own categories, for their icons and colours. */
  categories: readonly TripCategory[];
  /** Large text (`isLargeText`): the amounts go under the title. */
  stacked: boolean;
  canChange: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const money = (decimal: string, currency = tripCurrency) =>
    formatMoney(toNumber(decimal), currency);
  const m = useMessages().expenses;
  const nameOf = (u: { id: string; name: string }) => (u.id === viewerId ? m.you : u.name);
  /** Under an amount: the trip-currency amount (when paid in another) and the home amount. */
  const secondLine = [
    e.currency !== tripCurrency ? money(e.tripAmount) : null,
    home && e.homeAmount && e.currency !== home.currency
      ? money(e.homeAmount, home.currency)
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const share = shareInHome(e, home);
  /** Who paid, when, in what, and your share: under the title, and read out with it. */
  const about =
    [
      e.personal ? m.personal : m.paid(nameOf(e.paidBy), e.paidBy.id === viewerId),
      shortDate(e.spentAt),
      !e.isSettlement && categoryLabel(e.category),
    ]
      .filter(Boolean)
      .join(' · ') +
    (!mine && !e.isSettlement && toNumber(e.viewerShare)
      ? m.app.yourShare(money(e.viewerShare, e.currency))
      : '');
  /**
   * The amount, and under it what it comes to. Beside the title at normal text sizes; under it
   * above 1.3× (`isLargeText`), where beside it they'd squeeze the title until it broke mid-word.
   */
  const amounts = (align: 'flex-start' | 'flex-end') => (
    <View style={{ alignItems: align }}>
      {mine && !e.personal ? (
        // Mine shows what a shared expense cost you first, and the full amount under it.
        <>
          <Text variant="strong" numberOfLines={1}>
            {money(e.viewerShare, e.currency)}
          </Text>
          <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
            {m.ofAmount(money(e.amount, e.currency))}
          </Text>
          {share && (
            <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
              {share}
            </Text>
          )}
        </>
      ) : (
        <Text variant="strong" numberOfLines={1}>
          {money(e.amount, e.currency)}
        </Text>
      )}
      {(!mine || e.personal) && secondLine !== '' && (
        // What it counts as in the trip's totals, and in your own currency.
        <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
          ≈ {secondLine}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.row}>
      <Pressable
        disabled={!canChange}
        accessibilityRole={canChange ? 'button' : undefined}
        accessibilityLabel={
          canChange
            ? [
                m.app.editLabel(e.description, money(e.amount, e.currency)),
                about,
                e.excludeFromBudget && m.notInBudget,
              ]
                .filter(Boolean)
                .join('. ')
            : undefined
        }
        onPress={onEdit}
        style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
      >
        <CategoryTile look={expenseLook(e.category, categories)} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text
            variant="ui"
            color={e.isSettlement ? colors.inkSecondary : colors.ink}
            style={styles.semibold}
          >
            {e.description}
          </Text>
          <Text variant="meta" color={colors.inkMuted}>
            {about}
          </Text>
          {e.excludeFromBudget && (
            <View style={styles.marker}>
              <Text variant="meta" color={colors.inkSecondary} style={styles.bold}>
                {m.notInBudget}
              </Text>
            </View>
          )}
          {stacked && amounts('flex-start')}
        </View>
        {!stacked && amounts('flex-end')}
      </Pressable>
      {canDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.delete(e.description)}
          onPress={onDelete}
          style={styles.iconBtn}
        >
          <TrashIcon size={16} color={colors.inkMuted} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  marker: {
    alignSelf: 'flex-start',
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.surfaceMuted,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingLeft: space.m,
    paddingRight: space.xs,
    paddingVertical: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  rowMain: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
  },
  rowPressed: { opacity: 0.6 },
});
