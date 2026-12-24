import { useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import type { Text as RNText } from 'react-native';
import {
  AccessibilityInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import { Avatar } from '../../../../../src/components/Avatar';
import { Button } from '../../../../../src/components/Button';
import { ChevronRightIcon } from '../../../../../src/components/Icons';
import { BudgetCard } from '../../../../../src/components/expenses/BudgetCard';
import { ExpenseRow } from '../../../../../src/components/expenses/ExpenseRow';
import { MineList } from '../../../../../src/components/expenses/MineList';
import { CaptureOffer } from '../../../../../src/components/expenses/CaptureOffer';
import { ToReview } from '../../../../../src/components/expenses/ToReview';
import {
  useWalletCapture,
  WalletDisclosure,
} from '../../../../../src/components/WalletCaptureSetting';
import { SpendingStats } from '../../../../../src/components/expenses/SpendingStats';
import { ExpenseFilters } from '../../../../../src/components/ExpenseFilters';
import { KeyboardScreen } from '../../../../../src/components/KeyboardScreen';
import { Segmented } from '../../../../../src/components/Segmented';
import { ConfirmSheet } from '../../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import type { TripExpensesQuery } from '../../../../../src/gql/graphql';
import { messageFromError } from '../../../../../src/lib/errors';
import { settlementLine } from '../../../../../src/lib/expenses';
import {
  canChangeExpense,
  canDeleteExpense,
  filterExpenses,
  followCategory,
  isFiltered,
  NO_FILTER,
} from '../../../../../src/lib/shared';
import { formatMoney, toNumber } from '../../../../../src/lib/format';
import { useMessages } from '../../../../../src/lib/language';
import { inHome } from '../../../../../src/lib/shared';
import { isLargeText } from '../../../../../src/lib/textScale';
import { isTripOn } from '../../../../../src/lib/capture';
import { useToReview } from '../../../../../src/lib/captureStore';
import { walletCaptureSupported } from '../../../../../src/lib/walletListener';
import { useTrip } from '../../../../../src/lib/trip';
import { useReduceMotion } from '../../../../../src/lib/useReduceMotion';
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
      categories {
        id
        name
        icon
        color
      }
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
        stats {
          ...TripSpendingStats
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
        stats {
          ...TripSpendingStats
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

  fragment TripSpendingStats on SpendingStats {
    total
    leftOut
    byCategory {
      category
      amount
      percent
    }
    byDay {
      day
      counted
      leftOut
    }
    before {
      counted
      leftOut
    }
    after {
      counted
      leftOut
    }
    budgetPerDay
    averagePerDay
    notInAverage {
      beforeTrip
      laterDays
      afterTrip
    }
    today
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
const TABS: Tab[] = ['group', 'mine'];

/**
 * Expenses on the phone (rules §2 · 05 and M1–M4 · Expenses): your balance first, then Settle up
 * (the fewest payments), Balances, and the expenses, newest first. Amounts are decimal strings
 * from the API, formatted, never added up here.
 */
export default function ExpensesScreen() {
  const { trip, viewerId, canEdit, isOwner } = useTrip();
  const stacked = isLargeText(useWindowDimensions().fontScale);
  const toast = useToast();
  const all = useMessages();
  const m = all.expenses;
  const { data, loading, error, refetch } = useQuery(TripExpensesDocument, {
    variables: { id: trip.id },
  });
  const [record, { loading: recording }] = useMutation(RecordExpenseDocument);
  const [remove, { loading: removing }] = useMutation(RemoveExpenseDocument);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [deleteFailed, setDeleteFailed] = useState<string | null>(null);
  const review = useToReview(trip.id);
  const capture = useWalletCapture();
  const [openedAt] = useState(() => new Date(Date.now()));
  // Mine's one-time offer to capture Google Wallet payments: Android, the trip on, capture off.
  const offer =
    walletCaptureSupported() &&
    capture.state.status === 'ready' &&
    !capture.on &&
    !capture.state.offerDismissed &&
    isTripOn(trip, openedAt);
  const [refreshing, setRefreshing] = useState(false);
  // ?tab=mine opens the Mine tab (rules §2 · 05 · Group | Mine tabs); ?stats=open opens Spending
  // stats without changing the choice remembered on the phone.
  const params = useLocalSearchParams<{ tab?: string; stats?: string; category?: string }>();
  // "Show them" under the stats scrolls to the expense list.
  const scroller = useRef<ScrollViewInstance>(null);
  const listY = useRef(0);
  const reduceMotion = useReduceMotion();
  const listHead = useRef<ComponentRef<typeof RNText>>(null);
  const showList = () => {
    scroller.current?.scrollTo({
      y: Math.max(0, listY.current - space.m),
      animated: !reduceMotion.current,
    });
    // Screen readers follow: focus moves to the list's heading.
    if (listHead.current) AccessibilityInfo.sendAccessibilityEvent(listHead.current, 'focus');
  };
  // Waiting to be shown until it has a place on the screen.
  const listWanted = useRef(false);
  const showWantedList = useRef<() => void>(() => undefined);
  useEffect(() => {
    showWantedList.current = () => {
      if (!listWanted.current || !listY.current) return;
      listWanted.current = false;
      showList();
    };
  });
  const placeList = (y: number) => {
    listY.current = y;
    showWantedList.current();
  };
  const [tab, setTab] = useState<Tab>(params.tab === 'mine' ? 'mine' : 'group');
  // A link to the screen that is already open changes its params without remounting it.
  const [linkedTab, setLinkedTab] = useState(params.tab);
  if (params.tab !== linkedTab) {
    setLinkedTab(params.tab);
    if (params.tab === 'mine' || params.tab === 'group') setTab(params.tab);
  }
  // Each tab keeps its own search and category.
  const [filters, setFilters] = useState({ group: NO_FILTER, mine: NO_FILTER });
  const filter = filters[tab];
  // A list filtered by a trip category follows it when someone renames or deletes it.
  const own = data?.trip?.categories;
  const [knownCategories, setKnownCategories] = useState(own);
  if (own && own !== knownCategories) {
    setKnownCategories(own);
    const follow = (f: typeof NO_FILTER) => ({
      ...f,
      category: followCategory(f.category, knownCategories ?? own, own, ''),
    });
    setFilters({ group: follow(filters.group), mine: follow(filters.mine) });
  }
  // Categories opens the list on one category (`&category=`). Used once, then taken off the
  // address, so the same one can be opened again.
  const [linkedCategory, setLinkedCategory] = useState<string>();
  if (params.category !== linkedCategory) {
    setLinkedCategory(params.category);
    if (params.category) {
      const to: Tab = params.tab === 'mine' ? 'mine' : 'group';
      setTab(to);
      setFilters({ ...filters, [to]: { ...NO_FILTER, category: params.category } });
    }
  }
  useEffect(() => {
    if (!params.category) return;
    router.setParams({ category: undefined });
    listWanted.current = true;
    // The other tab's list is laid out a frame after it is drawn; one still loading, once it is.
    requestAnimationFrame(() => requestAnimationFrame(() => showWantedList.current()));
  }, [params.category]);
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

  const categoriesButton = canEdit && (
    <Pressable
      testID="open-categories"
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/trips/[id]/expenses/categories', params: { id: trip.id } })
      }
      style={styles.headLink}
    >
      <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
        {all.categories.title}
      </Text>
    </Pressable>
  );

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
            description: m.settlementDescription(s.from.name, s.to.name),
            category: 'Settlement',
            amount: s.amount,
            paidById: s.from.id,
            splitMethod: 'EXACT',
            splits: [{ userId: s.to.id, value: s.amount }],
          },
        },
      });
      await refetch();
      toast(m.recorded(s.from.name, s.to.name, money(s.amount)));
    } catch (err) {
      toast(messageFromError(err, m.app.recordFailed), 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteFailed(null);
    try {
      await remove({ variables: { id: deleting.id } });
      setDeleting(null);
      await refetch();
      toast(m.app.deleted);
    } catch (err) {
      setDeleteFailed(messageFromError(err, m.app.deleteFailed));
    }
  };

  const header = (
    <View style={stacked ? styles.headStack : styles.headRow}>
      <View style={[stacked ? styles.headTextStacked : styles.headText, { gap: 2 }]}>
        <Text variant="headline" accessibilityRole="header">
          {m.title}
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          {m.subtitle(trip.currency, home?.currency ?? null)}
        </Text>
        <Pressable accessibilityRole="button" onPress={chooseCurrency} style={styles.currencyLink}>
          <Text variant="meta" color={colors.accentStrong} style={styles.bold}>
            {homeCurrency && homeCurrency !== trip.currency
              ? m.app.alsoInChange(homeCurrency)
              : m.app.showInYours}
          </Text>
        </Pressable>
      </View>
      {/* Anyone, viewers included, can add a personal expense from Mine. */}
      {(canEdit || tab === 'mine') && (
        <Button label={m.app.plusExpense} accessibilityLabel={m.addExpense} onPress={add} />
      )}
    </View>
  );
  const tabs = (
    <Segmented
      label={m.tabsLabel}
      value={tab}
      onChange={setTab}
      options={TABS.map((value) => {
        // Mine counts the captured payments waiting in To review ("Mine · 2").
        const waiting = value === 'mine' ? (review.payments?.length ?? 0) : 0;
        return { value, label: waiting > 0 ? `${m.tabs[value]} · ${waiting}` : m.tabs[value] };
      })}
    />
  );

  let body;
  if (loading && !data) {
    body = (
      <>
        <Skeleton style={{ height: 132, borderRadius: radius.card }} />
        {/* Spending stats' header, so the page doesn't jump when it arrives. */}
        <View testID="spending-stats-loading">
          <Skeleton style={{ height: 56, borderRadius: radius.card }} />
        </View>
        <Skeleton style={{ height: 160, borderRadius: radius.card }} />
        <Skeleton style={{ height: 240, borderRadius: radius.card }} />
      </>
    );
  } else if (error || !data?.trip) {
    body = <ErrorBlock message={m.loadFailed} onRetry={() => void refetch()} />;
  } else {
    const t = data.trip;
    const balance = toNumber(t.expenseSummary.viewerBalance);
    const owe = balance < 0;
    const maxAbs = Math.max(1, ...t.balances.map((b) => Math.abs(toNumber(b.amount))));
    const who = { viewerId, canEdit, isOwner };
    const canDelete = (e: Expense) => canDeleteExpense(e, who);
    const canChange = (e: Expense) => canChangeExpense(e, who);
    const budget = t.expenseSummary.budget;
    const list = tab === 'mine' ? t.myExpenses : t.expenses;
    const shown = filterExpenses(list, filter, viewerId);
    const row = (e: Expense) => (
      <ExpenseRow
        key={e.id}
        expense={e}
        mine={tab === 'mine'}
        tripCurrency={trip.currency}
        home={home}
        viewerId={viewerId}
        categories={t.categories}
        stacked={stacked}
        canChange={canChange(e)}
        canDelete={canDelete(e)}
        onEdit={() => edit(e)}
        onDelete={() => setDeleting(e)}
      />
    );

    body =
      tab === 'mine' ? (
        <MineList
          expenses={t.myExpenses}
          spending={t.mySpending}
          filter={filter}
          onFilter={setFilter}
          viewerId={viewerId}
          currency={trip.currency}
          home={home}
          categories={t.categories}
          headAction={categoriesButton}
          row={row}
          onAdd={add}
          onSetBudget={setMyBudget}
          toReview={
            <>
              {offer && <CaptureOffer capture={capture} />}
              <ToReview
                payments={review.payments ?? []}
                failed={review.failed}
                onRetry={review.reload}
                captureOn={capture.on}
              />
            </>
          }
          onListLayout={placeList}
          listHeadRef={listHead}
          stats={
            <SpendingStats
              stats={t.mySpending.stats}
              currency={trip.currency}
              mine
              leftToday={t.mySpending.budget?.leftToday ?? null}
              todayShare={t.mySpending.budget?.perDay ?? null}
              listFiltered={isFiltered(filter)}
              category={filter.category}
              onCategory={(category) => setFilter({ ...filter, category })}
              matching={shown.length}
              onShowList={showList}
              onClearFilters={() => setFilter({ ...NO_FILTER, category: filter.category })}
              startOpen={params.stats === 'open'}
              categories={t.categories}
            />
          }
        />
      ) : (
        <>
          <View
            accessible
            accessibilityLabel={m.app.balanceLabel(money(t.expenseSummary.viewerBalance, true))}
            style={[styles.balance, { backgroundColor: owe ? colors.negativeInk : colors.money }]}
          >
            <Text variant="ui" color={colors.surface} style={styles.bold}>
              {m.yourBalance}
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
              {owe ? m.app.oweGroup : balance > 0 ? m.app.groupOwes : m.app.allSquare}
            </Text>
            <View style={styles.statRow}>
              <Stat
                label={m.tripTotal}
                value={money(t.expenseSummary.total)}
                note={inHome(t.expenseSummary.total, home)}
              />
              <Stat
                label={m.youPaid}
                value={money(t.expenseSummary.viewerPaid)}
                note={inHome(t.expenseSummary.viewerPaid, home)}
              />
            </View>
          </View>
          {homeCurrency && homeCurrency !== trip.currency && !home && (
            <Text variant="meta" color={colors.inkMuted}>
              {m.noRate(trip.currency, homeCurrency)}
            </Text>
          )}
          {offer && <CaptureOffer capture={capture} tab="group" />}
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
                    {m.budget.group.title}
                  </Text>
                  <Text variant="meta" color={colors.inkMuted}>
                    {m.budget.group.empty}
                  </Text>
                </View>
                <Button
                  variant="secondary"
                  label={m.budget.group.set}
                  onPress={setBudget}
                  style={{ alignSelf: 'flex-start' }}
                />
              </View>
            )
          )}

          <View style={styles.card}>
            <View style={{ gap: 2 }}>
              <Text variant="title" accessibilityRole="header">
                {m.settleUp}
              </Text>
              <Text variant="meta" color={colors.inkMuted}>
                {t.settlements.length === 0
                  ? m.everyoneSquare
                  : m.paymentsClear(t.settlements.length)}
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
                      label={m.markPaid(money(s.amount))}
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
                {m.balances}
              </Text>
              {t.balances.map((b) => {
                const v = toNumber(b.amount);
                const w = `${Math.round((Math.abs(v) / maxAbs) * 100)}%` as const;
                return (
                  <View
                    key={b.user.id}
                    style={styles.balanceRow}
                    accessible
                    accessibilityLabel={m.app.balanceRow(
                      b.user.name,
                      b.user.id === viewerId,
                      money(b.amount, true),
                    )}
                  >
                    <Text variant="ui" numberOfLines={1} style={[styles.semibold, { width: 88 }]}>
                      {b.user.id === viewerId ? m.nameYou(b.user.name) : b.user.name}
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

          {/* After Budget, Settle up and Balances: right above the list its category bars filter. */}
          <SpendingStats
            stats={t.expenseSummary.stats}
            currency={trip.currency}
            leftToday={t.expenseSummary.budget?.leftToday ?? null}
            todayShare={t.expenseSummary.budget?.perDay ?? null}
            listFiltered={isFiltered(filter)}
            category={filter.category}
            onCategory={(category) => setFilter({ ...filter, category })}
            matching={shown.length}
            onShowList={showList}
            onClearFilters={() => setFilter({ ...NO_FILTER, category: filter.category })}
            startOpen={params.stats === 'open'}
            categories={t.categories}
          />

          <View
            style={[styles.card, { paddingHorizontal: 0, gap: 0 }]}
            onLayout={(e) => placeList(e.nativeEvent.layout.y)}
          >
            <View style={styles.listHead}>
              <Text ref={listHead} variant="title" accessibilityRole="header">
                {m.app.recent}
              </Text>
              <View style={styles.listHeadEnd}>
                {categoriesButton}
                <Text variant="meta" color={colors.inkMuted}>
                  {m.countTotal(t.expenseSummary.expenseCount)}
                </Text>
              </View>
            </View>
            {t.expenses.length === 0 ? (
              <View style={{ padding: space.m }}>
                <EmptyBlock
                  message={m.app.empty}
                  action={canEdit ? { label: m.app.addFirst, onPress: add } : undefined}
                />
              </View>
            ) : (
              <>
                <ExpenseFilters
                  expenses={t.expenses}
                  shown={shown}
                  filter={filter}
                  onChange={setFilter}
                  viewerId={viewerId}
                  currency={trip.currency}
                  categories={t.categories}
                />
                {shown.length === 0 && (
                  <View style={{ padding: space.m, paddingTop: 0 }}>
                    <EmptyBlock
                      message={m.app.noMatch}
                      action={{ label: m.clearFilters, onPress: () => setFilter(NO_FILTER) }}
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

  return (
    <KeyboardScreen>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        {header}
        {tabs}
        {body}
      </ScrollView>
      <WalletDisclosure capture={capture} />
      {deleting && (
        <ConfirmSheet
          title={m.deleteTitle}
          body={m.app.deleteBody(
            deleting.description,
            money(deleting.amount, false, deleting.currency),
            !!deleting.personal,
          )}
          confirmLabel={m.deleteConfirm}
          busy={removing}
          error={deleteFailed}
          onConfirm={() => void confirmDelete()}
          onClose={() => {
            setDeleting(null);
            setDeleteFailed(null);
          }}
        />
      )}
    </KeyboardScreen>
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
  listHeadEnd: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  headLink: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.m,
    paddingBottom: space.s,
  },
});
