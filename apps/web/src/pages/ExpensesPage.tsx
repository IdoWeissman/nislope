import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Avatar } from '../components/Avatar';
import { PageHeader, StatTile } from '../components/Bits';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { filterExpenses, isFiltered, NO_FILTER } from '../lib/expenseFilters';
import { ExpenseFilters } from './expenses/ExpenseFilters';
import { ArrowRightIcon, CheckIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { Segmented } from '../components/Segmented';
import { EmptyState, ErrorState, Skeleton } from '../components/States';
import { useToast } from '../components/Toast';
import { messageFromError } from '../lib/errors';
import { formatMoney, toNumber } from '../lib/format';
import { useMemberIndexOf, useTrip } from '../lib/trip';
import { AddExpenseDialog } from './expenses/AddExpenseDialog';
import { NotInBudget } from './expenses/OutOfBudget';
import { BudgetCard, BudgetDialog } from './expenses/Budget';
import { canChangeExpense, canDeleteExpense } from '../lib/expensePermissions';
import { inHome } from '../lib/home';
import { HomeCurrencyDialog } from './expenses/HomeCurrency';
import { MineList } from './expenses/MineList';
import { SpendingStats } from './expenses/SpendingStats';
import {
  AddExpenseDocument,
  DeleteExpenseDocument,
  ExpensesDocument,
  type ExpenseRow,
} from './expenses/queries';

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
type Tab = 'group' | 'mine';
const TABS: { value: Tab; label: string }[] = [
  { value: 'group', label: 'Group' },
  { value: 'mine', label: 'Mine' },
];

export function ExpensesPage() {
  const { trip, viewerId, canEdit, isOwner } = useTrip();
  const avatarIndex = useMemberIndexOf();
  const toast = useToast();
  // ?add opens the dialog, so Today (and others) can link straight to it; ?edit=<id> edits an
  // expense and ?budget sets the budget (?my-budget the viewer's own), so Back closes them too.
  // ?tab=mine is the Mine tab, kept while a dialog is open over it. ?stats=open opens Spending
  // stats without changing the choice remembered on this device; ?stats=day also scrolls to its
  // day chart.
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'mine' ? 'mine' : 'group';
  const statsOpen = params.get('stats') === 'open';
  const statsDays = params.get('stats') === 'day';
  const inTab = (rest: Record<string, string> = {}) =>
    tab === 'mine' ? { tab: 'mine', ...rest } : rest;
  const adding = params.has('add');
  const editingId = params.get('edit');
  const budgeting = params.has('budget');
  const budgetingMine = params.has('my-budget');
  const choosingHome = params.has('currency');
  const open = (key: 'edit' | 'budget' | 'my-budget' | 'currency', value = '') =>
    setParams(inTab({ [key]: value }));
  const closeDialog = () => setParams(inTab(), { replace: true });
  const fromSetup = params.get('from') === 'setup';
  const navigate = useNavigate();
  const setAdding = (open: boolean) =>
    setParams(inTab(open ? { add: '' } : {}), { replace: !open });
  const setTab = (next: Tab) => setParams(next === 'mine' ? { tab: 'mine' } : {});
  const [deleting, setDeleting] = useState<ExpenseRow | null>(null);
  // Kept on the page, not the URL, so opening and closing a dialog keeps the list as it was. Each
  // tab keeps its own.
  const [filters, setFilters] = useState({ group: NO_FILTER, mine: NO_FILTER });
  const filter = filters.group;
  const setFilter = (next: typeof NO_FILTER) => setFilters({ ...filters, group: next });
  const { data, loading, error, refetch } = useQuery(ExpensesDocument, {
    variables: { id: trip.id },
  });
  const [record, { loading: recording }] = useMutation(AddExpenseDocument);
  const [remove, { loading: removing }] = useMutation(DeleteExpenseDocument);

  const money = (decimal: string, signed = false, currency = trip.currency) =>
    formatMoney(toNumber(decimal), currency, signed);
  const homeCurrency = data?.me?.homeCurrency ?? null;
  const home = data?.trip?.homeRate ?? null;
  /**
   * An expense's own amount; under it what it counts as in the trip's currency (when paid in
   * another) and in the viewer's home currency (at the rate of the day it was spent).
   */
  const converted = (e: ExpenseRow) => {
    const parts = [
      e.currency !== trip.currency ? money(e.tripAmount) : null,
      home && e.homeAmount && e.currency !== home.currency
        ? money(e.homeAmount, false, home.currency)
        : null,
    ].filter(Boolean);
    return (
      parts.length > 0 && (
        <span className="block text-xs font-normal text-ink-muted">≈ {parts.join(' · ')}</span>
      )
    );
  };
  const name = (u: { id: string; name: string }) => (u.id === viewerId ? 'You' : u.name);

  const header = (
    <PageHeader
      title="Expenses"
      subtitle={`Totals in ${trip.currency}${home ? ` · ≈ ${home.currency} at today’s rate` : ''} · split equally unless noted`}
      actions={
        <>
          <Button variant="secondary" onClick={() => open('currency')}>
            {homeCurrency && homeCurrency !== trip.currency
              ? `Also in ${homeCurrency}`
              : 'Your currency'}
          </Button>
          {/* Anyone, viewers included, can add a personal expense from Mine. */}
          {(canEdit || tab === 'mine') && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon />
              Add expense
            </Button>
          )}
        </>
      }
    />
  );

  const tabs = (
    <Segmented
      label="Expenses to show"
      value={tab}
      onChange={setTab}
      options={TABS}
      className="w-full sm:w-72"
    />
  );

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        {tabs}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[100px]" />
          ))}
        </div>
        <div data-testid="spending-stats-loading">
          <Skeleton className="h-14" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (error || !data?.trip)
    return (
      <div className="flex flex-col gap-6">
        {header}
        {tabs}
        <ErrorState message="We couldn't load expenses." onRetry={() => void refetch()} />
      </div>
    );

  const t = data.trip;
  const shown = filterExpenses(t.expenses, filter, viewerId);
  // "Show them" under the stats: bring the list into view and keyboard focus with it.
  const showList = () => {
    const list = document.getElementById('expense-list');
    list?.scrollIntoView?.({ block: 'start' });
    list?.focus({ preventScroll: true });
  };
  const balance = toNumber(t.expenseSummary.viewerBalance);
  const maxAbs = Math.max(1, ...t.balances.map((b) => Math.abs(toNumber(b.amount))));
  const who = { viewerId, canEdit, isOwner };
  const canDelete = (e: ExpenseRow) => canDeleteExpense(e, who);
  const canChange = (e: ExpenseRow) => canChangeExpense(e, who);
  const editing = editingId
    ? [...t.expenses, ...t.myExpenses].find((e) => e.id === editingId && canChange(e))
    : null;
  const editButton = (e: ExpenseRow, className: string) =>
    canChange(e) && (
      <button
        type="button"
        aria-label={`Edit ${e.description}`}
        onClick={() => open('edit', e.id)}
        className={`flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-ink ${className}`}
      >
        <PencilIcon size={16} />
      </button>
    );

  const deleteButton = (e: ExpenseRow, className: string) =>
    canDelete(e) && (
      <button
        type="button"
        aria-label={`Delete ${e.description}`}
        onClick={() => setDeleting(e)}
        className={`flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-negative-ink ${className}`}
      >
        <TrashIcon size={16} />
      </button>
    );

  const markPaid = async (s: (typeof t.settlements)[number]) => {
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
      toast(messageFromError(err), 'error');
    }
  };

  const dialogs = (
    <>
      {adding && (
        <AddExpenseDialog
          startPersonal={tab === 'mine'}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            void refetch();
            toast('Expense added.');
            if (fromSetup) void navigate(`/trips/${trip.id}/overview`);
          }}
        />
      )}
      {editing && (
        <AddExpenseDialog
          key={editing.id}
          expense={editing}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            void refetch();
            toast('Expense updated.');
          }}
        />
      )}
      {choosingHome && (
        <HomeCurrencyDialog
          current={homeCurrency}
          tripCurrency={trip.currency}
          onClose={closeDialog}
          onSaved={(message) => {
            closeDialog();
            void refetch();
            toast(message);
          }}
        />
      )}
      {budgeting && canEdit && (
        <BudgetDialog
          tripId={trip.id}
          currency={trip.currency}
          current={t.budget}
          onClose={closeDialog}
          onSaved={(message) => {
            closeDialog();
            void refetch();
            toast(message);
          }}
        />
      )}
      {budgetingMine && (
        <BudgetDialog
          personal
          tripId={trip.id}
          currency={trip.currency}
          current={t.mySpending.budget?.total}
          onClose={closeDialog}
          onSaved={(message) => {
            closeDialog();
            void refetch();
            toast(message);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete expense?"
          body={
            deleting.personal
              ? `“${deleting.description}” (${money(deleting.amount, false, deleting.currency)}) will be removed.`
              : `“${deleting.description}” (${money(deleting.amount, false, deleting.currency)}) will be removed and balances recalculated.`
          }
          confirmLabel="Delete"
          busy={removing}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await remove({ variables: { id: deleting.id } });
              setDeleting(null);
              await refetch();
            } catch (err) {
              toast(messageFromError(err), 'error');
            }
          }}
        />
      )}
    </>
  );

  if (tab === 'mine') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        {tabs}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          <StatTile
            label="Personal"
            value={money(t.mySpending.personal)}
            note={inHome(t.mySpending.personal, home)}
          />
          <StatTile
            label="My share of group"
            value={money(t.mySpending.groupShare)}
            note={inHome(t.mySpending.groupShare, home)}
          />
          <div className="order-first col-span-2 md:order-none md:col-span-1">
            <StatTile
              label="My trip"
              value={money(t.mySpending.total)}
              note={inHome(t.mySpending.total, home)}
            />
          </div>
        </div>
        {/* In the row so that on a phone the budget comes first and the stats sit above the list. */}
        <div className="flex flex-wrap items-start gap-6">
          <div className="min-w-0 basis-full empty:hidden">
            <SpendingStats
              stats={t.mySpending.stats}
              currency={trip.currency}
              mine
              leftToday={t.mySpending.budget?.leftToday ?? null}
              todayShare={t.mySpending.budget?.perDay ?? null}
              listFiltered={isFiltered(filters.mine)}
              category={filters.mine.category}
              onCategory={(category) =>
                setFilters({ ...filters, mine: { ...filters.mine, category } })
              }
              matching={filterExpenses(t.myExpenses, filters.mine, viewerId).length}
              onShowList={showList}
              onClearFilters={() =>
                setFilters({ ...filters, mine: { ...NO_FILTER, category: filters.mine.category } })
              }
              startOpen={statsOpen}
              showDays={statsDays}
            />
          </div>
          <div id="expense-list" tabIndex={-1} className="min-w-0 flex-[999_1_460px] scroll-mt-4">
            <MineList
              expenses={t.myExpenses}
              filter={filters.mine}
              onFilter={(next) => setFilters({ ...filters, mine: next })}
              viewerId={viewerId}
              currency={trip.currency}
              avatarIndex={avatarIndex}
              home={home}
              converted={converted}
              actions={(e) => (
                <>
                  {editButton(e, '')}
                  {deleteButton(e, '')}
                </>
              )}
              onAdd={() => setAdding(true)}
            />
          </div>
          <div className="order-first flex flex-[1_1_320px] flex-col gap-6 md:order-none">
            <BudgetCard
              personal
              budget={t.mySpending.budget}
              currency={trip.currency}
              home={home}
              canEdit
              onEdit={() => open('my-budget')}
            />
          </div>
        </div>
        {dialogs}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {header}
      {tabs}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        <StatTile
          label="Trip total"
          value={money(t.expenseSummary.total)}
          note={inHome(t.expenseSummary.total, home)}
        />
        <StatTile
          label="You paid"
          value={money(t.expenseSummary.viewerPaid)}
          note={inHome(t.expenseSummary.viewerPaid, home)}
        />
        <div className="order-first col-span-2 md:order-none md:col-span-1">
          <StatTile
            label="Your balance"
            value={money(t.expenseSummary.viewerBalance, true)}
            tone={balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'default'}
            note={balance ? inHome(t.expenseSummary.viewerBalance, home, true) : null}
          >
            <span className="text-sm font-semibold">
              {balance > 0 ? 'owed to you' : balance < 0 ? 'you owe' : 'all square'}
            </span>
          </StatTile>
        </div>
      </div>
      {homeCurrency && homeCurrency !== trip.currency && !home && (
        <p className="-mt-3 text-[13px] text-ink-muted">
          There’s no published rate from {trip.currency} to {homeCurrency} today, so amounts aren’t
          shown in {homeCurrency}.
        </p>
      )}
      {/* In the row so that on a phone Budget, Settle up and Balances come first, then the stats
          right above the list they filter. */}
      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 basis-full empty:hidden">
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
            startOpen={statsOpen}
            showDays={statsDays}
          />
        </div>
        <section
          id="expense-list"
          tabIndex={-1}
          aria-label="Expense list"
          className="scroll-mt-4 min-w-0 flex-[999_1_460px] rounded-card border border-border bg-surface py-2"
        >
          <div className="flex items-center justify-between px-5 py-3">
            <h2 className="text-card-title font-bold">Expenses</h2>
            <span className="text-[13px] text-ink-muted">
              {t.expenseSummary.expenseCount} total
            </span>
          </div>
          {t.expenses.length === 0 ? (
            <div className="px-5 pb-4">
              <EmptyState
                title="No expenses yet"
                body="Log the first one and Nislope will keep track of who owes whom."
              />
            </div>
          ) : (
            <>
              <ExpenseFilters
                expenses={t.expenses}
                shown={shown}
                filter={filter}
                onChange={setFilter}
                viewerId={viewerId}
                currency={trip.currency}
              />
              {shown.length === 0 && (
                <div className="px-5 pb-4">
                  <EmptyState
                    title="No expenses match"
                    body="Try another word, or clear the filters to see every expense."
                    action={
                      <Button variant="secondary" onClick={() => setFilter(NO_FILTER)}>
                        Clear filters
                      </Button>
                    }
                  />
                </div>
              )}
              <ul className="flex flex-col md:hidden">
                {shown.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center gap-3 border-t border-surface-muted px-4 py-3"
                  >
                    <Avatar name={e.paidBy.name} index={avatarIndex(e.paidBy.id)} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span
                        className={`text-sm font-semibold ${e.isSettlement ? 'text-ink-secondary' : ''}`}
                      >
                        {e.description}
                      </span>
                      <span className="text-xs text-ink-muted">
                        {name(e.paidBy)} paid · {DATE.format(new Date(e.spentAt))}
                      </span>
                      {e.excludeFromBudget && (
                        <span className="flex">
                          <NotInBudget />
                        </span>
                      )}
                    </span>
                    <span className="text-right text-sm font-bold figures">
                      {money(e.amount, false, e.currency)}
                      {converted(e)}
                    </span>
                    <span className="-mr-2 flex">
                      {editButton(e, '')}
                      {canDelete(e) && (
                        <button
                          type="button"
                          aria-label={`Delete ${e.description}`}
                          onClick={() => setDeleting(e)}
                          className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-negative-ink"
                        >
                          <TrashIcon size={16} />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <div className={`relative hidden overflow-x-auto ${shown.length ? 'md:block' : ''}`}>
                <table className="w-full min-w-[540px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-ink-muted">
                      <th scope="col" className="px-5 py-2.5 font-semibold">
                        Expense
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Paid by
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Amount
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Your share
                      </th>
                      <th scope="col" className="w-28 px-3 py-2.5">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((e) => (
                      <tr key={e.id} className="border-t border-surface-muted">
                        <td className="px-5 py-3.5">
                          <span className="flex flex-col gap-0.5">
                            <span
                              className={`font-semibold ${e.isSettlement ? 'text-ink-secondary' : ''}`}
                            >
                              {e.description}
                            </span>
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted">
                              {DATE.format(new Date(e.spentAt))} · {e.category}
                              {e.excludeFromBudget && <NotInBudget />}
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="flex items-center gap-2">
                            <Avatar
                              name={e.paidBy.name}
                              index={avatarIndex(e.paidBy.id)}
                              size="sm"
                            />
                            {name(e.paidBy)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-semibold figures">
                          {money(e.amount, false, e.currency)}
                          {converted(e)}
                        </td>
                        <td className="px-3 py-3.5 text-right text-ink-secondary figures">
                          {toNumber(e.viewerShare) ? money(e.viewerShare, false, e.currency) : '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="flex justify-end">
                            {editButton(e, 'hover:bg-surface-muted')}
                            {canDelete(e) && (
                              <button
                                type="button"
                                aria-label={`Delete ${e.description}`}
                                onClick={() => setDeleting(e)}
                                className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-negative-ink"
                              >
                                <TrashIcon size={16} />
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <div className="order-first flex flex-[1_1_320px] flex-col gap-6 md:order-none">
          <BudgetCard
            budget={t.expenseSummary.budget}
            currency={trip.currency}
            home={home}
            canEdit={canEdit}
            onEdit={() => open('budget')}
          />
          <section
            aria-label="Settle up"
            className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-card-title font-bold">Settle up</h2>
              <p className="text-[13px] text-ink-muted">
                {t.settlements.length === 0
                  ? 'Everyone is square.'
                  : `${t.settlements.length} ${t.settlements.length === 1 ? 'payment clears' : 'payments clear'} every balance.`}
              </p>
            </div>
            {t.settlements.map((s) => {
              const involvesMe = s.from.id === viewerId || s.to.id === viewerId;
              return (
                <div
                  key={`${s.from.id}-${s.to.id}`}
                  className={`flex flex-col gap-2.5 rounded-card p-3 ${involvesMe ? 'bg-money-tint' : 'bg-bg'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Avatar name={s.from.name} index={avatarIndex(s.from.id)} size="sm" />
                      <ArrowRightIcon size={16} className="text-ink-muted" />
                      <Avatar name={s.to.name} index={avatarIndex(s.to.id)} size="sm" />
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      {name(s.from)} {s.from.id === viewerId ? 'pay' : 'pays'}{' '}
                      {s.to.id === viewerId ? 'you' : s.to.name}
                    </span>
                    <span className="text-right text-[15px] font-bold figures">
                      {money(s.amount)}
                      {inHome(s.amount, home) && (
                        <span className="block text-xs font-normal text-ink-muted">
                          {inHome(s.amount, home)}
                        </span>
                      )}
                    </span>
                  </div>
                  {canEdit && (involvesMe || isOwner) && (
                    <Button
                      variant="secondary"
                      className="min-h-11 self-end px-3.5 text-sm"
                      disabled={recording}
                      onClick={() => void markPaid(s)}
                    >
                      <CheckIcon size={16} />
                      Mark {money(s.amount)} paid
                    </Button>
                  )}
                </div>
              );
            })}
          </section>

          <section
            aria-label="Balances"
            className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
          >
            <h2 className="text-card-title font-bold">Balances</h2>
            {t.balances.map((b) => {
              const v = toNumber(b.amount);
              const w = `${Math.round((Math.abs(v) / maxAbs) * 100)}%`;
              return (
                <div
                  key={b.user.id}
                  className="grid grid-cols-[92px_minmax(0,1fr)_96px] items-center gap-2.5 text-sm"
                >
                  <span className="truncate font-semibold">
                    {b.user.id === viewerId ? `${b.user.name} (you)` : b.user.name}
                  </span>
                  <div aria-hidden="true" className="flex h-2.5">
                    <div className="flex flex-1 justify-end border-r border-border-input">
                      <div
                        className="rounded-l-full bg-negative"
                        style={{ width: v < 0 ? w : '0%' }}
                      />
                    </div>
                    <div className="flex flex-1">
                      <div
                        className="rounded-r-full bg-money"
                        style={{ width: v > 0 ? w : '0%' }}
                      />
                    </div>
                  </div>
                  <span
                    className={`text-right font-bold figures ${v >= 0 ? 'text-money' : 'text-negative-ink'}`}
                  >
                    {money(b.amount, true)}
                  </span>
                </div>
              );
            })}
          </section>
        </div>
      </div>

      {dialogs}
    </div>
  );
}
