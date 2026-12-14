import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Avatar } from '../../../../../src/components/Avatar';
import { Button } from '../../../../../src/components/Button';
import { ChevronRightIcon, PencilIcon, TrashIcon } from '../../../../../src/components/Icons';
import { ExpenseFilters } from '../../../../../src/components/ExpenseFilters';
import { Segmented } from '../../../../../src/components/Segmented';
import { ConfirmSheet } from '../../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import type { TripExpensesQuery } from '../../../../../src/gql/graphql';
import { messageFromError } from '../../../../../src/lib/errors';
import { settlementLine } from '../../../../../src/lib/expenses';
import { filterExpenses, NO_FILTER } from '../../../../../src/lib/shared';
import { formatMoney, toNumber } from '../../../../../src/lib/format';
import { inHome, shareInHome, type HomeRate } from '../../../../../src/lib/shared';
import { isLargeText } from '../../../../../src/lib/textScale';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const TripExpensesDocument = graphql(`
  query TripExpenses($id: ID!) {
    me {
      id
      homeCurrency
    }
    trip(id: $id) {
      id
      currency
      budget
      homeRate {
        currency
        rate
        date
      }
      expenseSummary {
        total
        viewerPaid
        viewerBalance
        expenseCount
        budget {
          total
          spent
          remaining
          daysLeft
          perDay
          leftToday
        }
      }
      expenses {
        ...TripExpenseRow
      }
      myExpenses {
        ...TripExpenseRow
      }
      mySpending {
        personal
        groupShare
        total
        budget {
          total
          spent
          remaining
          daysLeft
          perDay
          leftToday
        }
      }
      balances {
        amount
        user {
          id
          name
        }
      }
      settlements {
        amount
        from {
          id
          name
        }
        to {
          id
          name
        }
      }
    }
  }

  fragment TripExpenseRow on Expense {
    id
    description
    category
    amount
    currency
    exchangeRate
    tripAmount
    homeAmount
    splitMethod
    spentAt
    viewerShare
    isSettlement
    personal
    excludeFromBudget
    paidBy {
      id
      name
    }
    splits {
      amount
      percent
      user {
        id
      }
    }
  }
`);

const RecordExpenseDocument = graphql(`
  mutation RecordExpense($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);

const RemoveExpenseDocument = graphql(`
  mutation RemoveExpense($id: ID!) {
    deleteExpense(id: $id)
  }
`);

type Trip = NonNullable<TripExpensesQuery['trip']>;
type Expense = Trip['expenses'][number];
type Settlement = Trip['settlements'][number];

type Tab = 'group' | 'mine';
const TABS: { value: Tab; label: string }[] = [
  { value: 'group', label: 'Group' },
  { value: 'mine', label: 'Mine' },
];

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * Expenses on the phone (rules §2 · 05 and M1–M4 · Expenses): your balance first, then Settle up
 * (the fewest payments), Balances, and the expenses, newest first. Amounts are decimal strings
 * from the API, formatted, never added up here.
 */
export default function ExpensesScreen() {
  const { trip, viewerId, canEdit, isOwner } = useTrip();
  const stacked = isLargeText(useWindowDimensions().fontScale);
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(TripExpensesDocument, {
    variables: { id: trip.id },
  });
  const [record, { loading: recording }] = useMutation(RecordExpenseDocument);
  const [remove, { loading: removing }] = useMutation(RemoveExpenseDocument);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // ?tab=mine opens the Mine tab (rules §2 · 05 · Group | Mine tabs).
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'mine' ? 'mine' : 'group');
  // Each tab keeps its own search and category.
  const [filters, setFilters] = useState({ group: NO_FILTER, mine: NO_FILTER });
  const filter = filters[tab];
  const setFilter = (next: typeof NO_FILTER) => setFilters({ ...filters, [tab]: next });
  const indexOf = useMemo(
    () => new Map(trip.members.map((m, i) => [m.user.id, i])),
    [trip.members],
  );
  const avatar = (u: { id: string; name: string }, size = 32) => (
    <Avatar name={u.name} index={indexOf.get(u.id) ?? 0} size={size} />
  );
  const money = (decimal: string, signed = false, currency = trip.currency) =>
    formatMoney(toNumber(decimal), currency, signed);
  const nameOf = (u: { id: string; name: string }) => (u.id === viewerId ? 'You' : u.name);
  const add = () =>
    router.push({
      pathname: '/trips/[id]/expenses/add',
      params: tab === 'mine' ? { id: trip.id, personal: '1' } : { id: trip.id },
    });
  const edit = (e: Expense) =>
    router.push({
      pathname: '/trips/[id]/expenses/[expenseId]',
      params: { id: trip.id, expenseId: e.id },
    });
  const homeCurrency = data?.me?.homeCurrency ?? null;
  const home = data?.trip?.homeRate ?? null;
  const chooseCurrency = () =>
    router.push({ pathname: '/trips/[id]/expenses/currency', params: { id: trip.id } });
  const setBudget = () =>
    router.push({ pathname: '/trips/[id]/expenses/budget', params: { id: trip.id } });
  const setMyBudget = () =>
    router.push({ pathname: '/trips/[id]/expenses/my-budget', params: { id: trip.id } });

  const refresh = async () => {
    setRefreshing(true);
    await refetch().catch(() => undefined);
    setRefreshing(false);
  };

  const markPaid = async (s: Settlement) => {
    try {
      await record({
        variables: {
          input: {
            tripId: trip.id,
            description: `${s.from.name} paid ${s.to.name}`,
            category: 'Settlement',
            amount: s.amount,
            paidById: s.from.id,
            splitMethod: 'EXACT',
            splits: [{ userId: s.to.id, value: s.amount }],
          },
        },
      });
      await refetch();
      toast(`Recorded: ${s.from.name} paid ${s.to.name} ${money(s.amount)}.`);
    } catch (err) {
      toast(messageFromError(err, "Couldn't record the payment. Please try again."), 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove({ variables: { id: deleting.id } });
      setDeleting(null);
      await refetch();
      toast('Expense deleted.');
    } catch (err) {
      toast(messageFromError(err, "Couldn't delete the expense. Please try again."), 'error');
    }
  };

  const header = (
    <View style={stacked ? styles.headStack : styles.headRow}>
      <View style={[stacked ? styles.headTextStacked : styles.headText, { gap: 2 }]}>
        <Text variant="headline" accessibilityRole="header">
          Expenses
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          Totals in {trip.currency}
          {home ? ` · ≈ ${home.currency} at today’s rate` : ''} · split equally unless noted
        </Text>
        <Pressable accessibilityRole="button" onPress={chooseCurrency} style={styles.currencyLink}>
          <Text variant="meta" color={colors.accentStrong} style={styles.bold}>
            {homeCurrency && homeCurrency !== trip.currency
              ? `Also in ${homeCurrency} · Change`
              : 'Show amounts in your currency'}
          </Text>
        </Pressable>
      </View>
      {/* Anyone, viewers included, can add a personal expense from Mine. */}
      {(canEdit || tab === 'mine') && (
        <Button label="+ Expense" accessibilityLabel="Add expense" onPress={add} />
      )}
    </View>
  );
  const tabs = <Segmented label="Expenses to show" value={tab} onChange={setTab} options={TABS} />;

  let body;
  if (loading && !data) {
    body = (
      <>
        <Skeleton style={{ height: 132, borderRadius: radius.card }} />
        <Skeleton style={{ height: 160, borderRadius: radius.card }} />
        <Skeleton style={{ height: 240, borderRadius: radius.card }} />
      </>
    );
  } else if (error || !data?.trip) {
    body = <ErrorBlock message="We couldn't load expenses." onRetry={() => void refetch()} />;
  } else {
    const t = data.trip;
    const balance = toNumber(t.expenseSummary.viewerBalance);
    const owe = balance < 0;
    const maxAbs = Math.max(1, ...t.balances.map((b) => Math.abs(toNumber(b.amount))));
    // A personal expense is only ever its payer's to change, at any role.
    const canDelete = (e: Expense) =>
      e.personal ? e.paidBy.id === viewerId : canEdit && (isOwner || e.paidBy.id === viewerId);
    // A recorded payment is deleted and recorded again rather than edited.
    const canChange = (e: Expense) => canDelete(e) && !e.isSettlement;
    const budget = t.expenseSummary.budget;
    const list = tab === 'mine' ? t.myExpenses : t.expenses;
    const shown = filterExpenses(list, filter, viewerId);
    /** Under an amount: the trip-currency amount (when paid in another) and the home amount. */
    const secondLine = (e: Expense) =>
      [
        e.currency !== trip.currency ? money(e.tripAmount) : null,
        home && e.homeAmount && e.currency !== home.currency
          ? money(e.homeAmount, false, home.currency)
          : null,
      ]
        .filter(Boolean)
        .join(' · ');
    /**
     * The amount, and under it what it comes to. Beside the title at normal text sizes; under it
     * above 1.3× (`isLargeText`), where beside it they'd squeeze the title until it broke mid-word.
     */
    const amounts = (e: Expense, align: 'flex-start' | 'flex-end') => (
      <View style={{ alignItems: align }}>
        {tab === 'mine' && !e.personal ? (
          // Mine shows what a shared expense cost you first, and the full amount under it.
          <>
            <Text variant="strong" numberOfLines={1}>
              {money(e.viewerShare, false, e.currency)}
            </Text>
            <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
              of {money(e.amount, false, e.currency)}
            </Text>
            {shareInHome(e, home) && (
              <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                {shareInHome(e, home)}
              </Text>
            )}
          </>
        ) : (
          <Text variant="strong" numberOfLines={1}>
            {money(e.amount, false, e.currency)}
          </Text>
        )}
        {(tab === 'group' || e.personal) && secondLine(e) && (
          // What it counts as in the trip's totals, and in your own currency.
          <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
            ≈ {secondLine(e)}
          </Text>
        )}
      </View>
    );

    const rows = shown.map((e) => (
      <View key={e.id} style={styles.row}>
        <Pressable
          disabled={!canChange(e)}
          accessibilityRole={canChange(e) ? 'button' : undefined}
          accessibilityLabel={
            canChange(e)
              ? `Edit ${e.description}, ${money(e.amount, false, e.currency)}`
              : undefined
          }
          onPress={() => edit(e)}
          style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
        >
          {avatar(e.paidBy)}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text
              variant="ui"
              color={e.isSettlement ? colors.inkSecondary : colors.ink}
              style={styles.semibold}
            >
              {e.description}
            </Text>
            <Text variant="meta" color={colors.inkMuted}>
              {e.personal ? 'Personal' : `${nameOf(e.paidBy)} paid`} ·{' '}
              {DATE.format(new Date(e.spentAt))}
              {e.isSettlement ? '' : ` · ${e.category}`}
              {tab === 'group' && !e.isSettlement && toNumber(e.viewerShare)
                ? ` · your share ${money(e.viewerShare, false, e.currency)}`
                : ''}
            </Text>
            {e.excludeFromBudget && (
              <View style={styles.marker}>
                <Text variant="meta" color={colors.inkSecondary} style={styles.bold}>
                  Not in budget
                </Text>
              </View>
            )}
            {stacked && amounts(e, 'flex-start')}
          </View>
          {!stacked && amounts(e, 'flex-end')}
        </Pressable>
        {canDelete(e) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${e.description}`}
            onPress={() => setDeleting(e)}
            style={styles.iconBtn}
          >
            <TrashIcon size={16} color={colors.inkMuted} />
          </Pressable>
        )}
      </View>
    ));

    const filtersFor = (all: readonly Expense[]) => (
      <>
        <ExpenseFilters
          expenses={all}
          shown={shown}
          filter={filter}
          onChange={setFilter}
          viewerId={viewerId}
          currency={trip.currency}
          mine={tab === 'mine'}
        />
        {shown.length === 0 && (
          <View style={{ padding: space.m, paddingTop: 0 }}>
            <EmptyBlock
              message="No expenses match. Try another word, or clear the filters."
              action={{ label: 'Clear filters', onPress: () => setFilter(NO_FILTER) }}
            />
          </View>
        )}
      </>
    );

    const my = t.mySpending;
    body =
      tab === 'mine' ? (
        <>
          {/* What the trip costs me (rules §2 · 05 · Mine tab): personal plus my share of group. */}
          <View
            accessible
            accessibilityLabel={`My trip, ${money(my.total)}: personal ${money(my.personal)}, my share of group ${money(my.groupShare)}`}
            style={styles.card}
          >
            <Text variant="ui" color={colors.inkMuted} style={styles.bold}>
              My trip
            </Text>
            <Text variant="count">{money(my.total)}</Text>
            {inHome(my.total, home) && (
              <Text variant="meta" color={colors.inkMuted}>
                {inHome(my.total, home)}
              </Text>
            )}
            <View style={styles.statRow}>
              <MineStat
                label="Personal"
                value={money(my.personal)}
                note={inHome(my.personal, home)}
              />
              <MineStat
                label="My share of group"
                value={money(my.groupShare)}
                note={inHome(my.groupShare, home)}
              />
            </View>
          </View>
          {my.budget ? (
            <BudgetCard
              personal
              budget={my.budget}
              currency={trip.currency}
              home={home}
              onEdit={setMyBudget}
            />
          ) : (
            <View style={styles.card}>
              <View style={{ gap: 2 }}>
                <Text variant="title" accessibilityRole="header">
                  My budget
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  Set what you plan to spend: your personal expenses and your share of shared ones.
                  Only you see it.
                </Text>
              </View>
              <Button
                variant="secondary"
                label="Set my budget"
                onPress={setMyBudget}
                style={{ alignSelf: 'flex-start' }}
              />
            </View>
          )}
          <View style={[styles.card, { paddingHorizontal: 0, gap: 0 }]}>
            <View style={styles.listHead}>
              <Text variant="title" accessibilityRole="header">
                My expenses
              </Text>
              <Text variant="meta" color={colors.inkMuted}>
                {t.myExpenses.length} total
              </Text>
            </View>
            {t.myExpenses.length === 0 ? (
              <View style={{ padding: space.m }}>
                <EmptyBlock
                  message="Nothing of yours yet. Add your first personal expense: only you see it."
                  action={{ label: 'Add personal expense', onPress: add }}
                />
              </View>
            ) : (
              <>
                {filtersFor(t.myExpenses)}
                {rows}
              </>
            )}
          </View>
        </>
      ) : (
        <>
          <View
            accessible
            accessibilityLabel={`Your balance, ${money(t.expenseSummary.viewerBalance, true)}`}
            style={[styles.balance, { backgroundColor: owe ? colors.negativeInk : colors.money }]}
          >
            <Text variant="ui" color={colors.surface} style={styles.bold}>
              Your balance
            </Text>
            <Text variant="count" color={colors.surface}>
              {money(t.expenseSummary.viewerBalance, true)}
            </Text>
            {balance !== 0 && inHome(t.expenseSummary.viewerBalance, home, true) && (
              <Text variant="ui" color={colors.surface} style={styles.semibold}>
                {inHome(t.expenseSummary.viewerBalance, home, true)}
              </Text>
            )}
            <Text variant="ui" color={colors.surface}>
              {owe ? 'You owe the group' : balance > 0 ? 'The group owes you' : "You're all square"}
            </Text>
            <View style={styles.statRow}>
              <Stat
                label="Trip total"
                value={money(t.expenseSummary.total)}
                note={inHome(t.expenseSummary.total, home)}
              />
              <Stat
                label="You paid"
                value={money(t.expenseSummary.viewerPaid)}
                note={inHome(t.expenseSummary.viewerPaid, home)}
              />
            </View>
          </View>
          {homeCurrency && homeCurrency !== trip.currency && !home && (
            <Text variant="meta" color={colors.inkMuted}>
              There’s no published rate from {trip.currency} to {homeCurrency} today, so amounts
              aren’t shown in {homeCurrency}.
            </Text>
          )}

          {budget ? (
            <BudgetCard
              budget={budget}
              currency={trip.currency}
              home={home}
              onEdit={canEdit ? setBudget : undefined}
            />
          ) : (
            canEdit && (
              <View style={styles.card}>
                <View style={{ gap: 2 }}>
                  <Text variant="title" accessibilityRole="header">
                    Budget
                  </Text>
                  <Text variant="meta" color={colors.inkMuted}>
                    Set what the group plans to spend, and see what’s left each day.
                  </Text>
                </View>
                <Button
                  variant="secondary"
                  label="Set a budget"
                  onPress={setBudget}
                  style={{ alignSelf: 'flex-start' }}
                />
              </View>
            )
          )}

          <View style={styles.card}>
            <View style={{ gap: 2 }}>
              <Text variant="title" accessibilityRole="header">
                Settle up
              </Text>
              <Text variant="meta" color={colors.inkMuted}>
                {t.settlements.length === 0
                  ? 'Everyone is square.'
                  : `${t.settlements.length} ${t.settlements.length === 1 ? 'payment clears' : 'payments clear'} every balance.`}
              </Text>
            </View>
            {t.settlements.map((s) => {
              const mine = s.from.id === viewerId || s.to.id === viewerId;
              return (
                <View
                  key={`${s.from.id}-${s.to.id}`}
                  style={[styles.settle, { backgroundColor: mine ? colors.moneyTint : colors.bg }]}
                >
                  <View style={styles.settleRow}>
                    <View style={styles.pair} accessibilityElementsHidden>
                      {avatar(s.from, 28)}
                      <ChevronRightIcon size={14} color={colors.inkMuted} />
                      {avatar(s.to, 28)}
                    </View>
                    <Text variant="ui" style={{ flex: 1 }}>
                      {settlementLine(s, viewerId)}
                    </Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text variant="strong" numberOfLines={1}>
                        {money(s.amount)}
                      </Text>
                      {inHome(s.amount, home) && (
                        <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                          {inHome(s.amount, home)}
                        </Text>
                      )}
                    </View>
                  </View>
                  {canEdit && (mine || isOwner) && (
                    <Button
                      variant="secondary"
                      label={`Mark ${money(s.amount)} paid`}
                      disabled={recording}
                      onPress={() => void markPaid(s)}
                      style={{ alignSelf: 'flex-end', minHeight: TOUCH }}
                    />
                  )}
                </View>
              );
            })}
          </View>

          {t.balances.length > 0 && (
            <View style={styles.card}>
              <Text variant="title" accessibilityRole="header">
                Balances
              </Text>
              {t.balances.map((b) => {
                const v = toNumber(b.amount);
                const w = `${Math.round((Math.abs(v) / maxAbs) * 100)}%` as const;
                return (
                  <View
                    key={b.user.id}
                    style={styles.balanceRow}
                    accessible
                    accessibilityLabel={`${b.user.name}${b.user.id === viewerId ? ' (you)' : ''}, ${money(b.amount, true)}`}
                  >
                    <Text variant="ui" numberOfLines={1} style={[styles.semibold, { width: 88 }]}>
                      {b.user.id === viewerId ? `${b.user.name} (you)` : b.user.name}
                    </Text>
                    <View style={styles.bars}>
                      <View style={[styles.half, styles.left]}>
                        <View style={[styles.barNeg, { width: v < 0 ? w : '0%' }]} />
                      </View>
                      <View style={styles.half}>
                        <View style={[styles.barPos, { width: v > 0 ? w : '0%' }]} />
                      </View>
                    </View>
                    <Text
                      variant="ui"
                      color={v >= 0 ? colors.money : colors.negativeInk}
                      style={[styles.bold, { width: 84, textAlign: 'right' }]}
                    >
                      {money(b.amount, true)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          <View style={[styles.card, { paddingHorizontal: 0, gap: 0 }]}>
            <View style={styles.listHead}>
              <Text variant="title" accessibilityRole="header">
                Recent
              </Text>
              <Text variant="meta" color={colors.inkMuted}>
                {t.expenseSummary.expenseCount} total
              </Text>
            </View>
            {t.expenses.length === 0 ? (
              <View style={{ padding: space.m }}>
                <EmptyBlock
                  message="No expenses yet. Log the first one and Nislope keeps track of who owes whom."
                  action={canEdit ? { label: 'Add the first expense', onPress: add } : undefined}
                />
              </View>
            ) : (
              filtersFor(t.expenses)
            )}
            {t.expenses.length > 0 && rows}
          </View>
        </>
      );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        {header}
        {tabs}
        {body}
      </ScrollView>
      {deleting && (
        <ConfirmSheet
          title="Delete expense?"
          body={`“${deleting.description}” (${money(deleting.amount, false, deleting.currency)}) will be removed${deleting.personal ? '' : ' and balances recalculated'}.`}
          confirmLabel="Delete"
          busy={removing}
          onConfirm={() => void confirmDelete()}
          onClose={() => setDeleting(null)}
        />
      )}
    </View>
  );
}

type Budget = NonNullable<Trip['expenseSummary']['budget']>;

/**
 * The budget card (rules M1–M4 · Budget, §2 · 05 · Budget): what's left (or how far over), what's
 * been spent of the budget as a bar, then today's share while the trip is on, or the daily share
 * before it. Editors get **Edit**. `personal` is the viewer's own budget on Mine (§2 · 05 ·
 * Personal budget), which they can always change.
 */
function BudgetCard({
  budget,
  currency,
  home,
  onEdit,
  personal = false,
}: {
  budget: Budget;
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
            accessibilityLabel={`Left today, ${formatMoney(leftToday, currency, leftToday < 0)}. ${money(budget.perDay)} a day, ${days(budget.daysLeft)} left`}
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
                {money(budget.perDay)} a day · {days(budget.daysLeft)} left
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

function Stat({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="meta" color={colors.surface}>
        {label}
      </Text>
      <Text variant="strong" color={colors.surface}>
        {value}
      </Text>
      {note && (
        <Text variant="meta" color={colors.surface}>
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.l, paddingBottom: space.xl, gap: space.m },
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  marker: {
    alignSelf: 'flex-start',
    borderRadius: radius.chip,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.surfaceMuted,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  headText: { flex: 1 },
  // large text (§1.6): the text gets the full width and the button drops under it
  headStack: { alignItems: 'flex-start', gap: space.s + 4 },
  currencyLink: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  headTextStacked: { alignSelf: 'stretch' },
  balance: { borderRadius: radius.card, padding: space.m + 4, gap: space.xs },
  statRow: { flexDirection: 'row', gap: space.m, marginTop: space.s + 4 },
  card: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  settle: { gap: space.s + 2, padding: space.m - 4, borderRadius: radius.card },
  settleRow: { flexDirection: 'row', alignItems: 'center', gap: space.s + 2 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: space.s + 2, minHeight: 28 },
  bars: { flex: 1, height: 10, flexDirection: 'row' },
  half: { flex: 1, flexDirection: 'row' },
  left: { justifyContent: 'flex-end', borderRightWidth: 1, borderRightColor: colors.borderInput },
  barNeg: {
    height: 10,
    borderTopLeftRadius: 999,
    borderBottomLeftRadius: 999,
    backgroundColor: colors.negative,
  },
  barPos: {
    height: 10,
    borderTopRightRadius: 999,
    borderBottomRightRadius: 999,
    backgroundColor: colors.money,
  },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.m,
    paddingBottom: space.s,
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
