import { useMutation, useQuery } from '@apollo/client/react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DateField } from '../../components/DateField';
import { Dialog } from '../../components/Dialog';
import { SelectField, TextField } from '../../components/Fields';
import { Segmented } from '../../components/Segmented';
import { useToast } from '../../components/Toast';
import type { SplitMethod } from '../../gql/graphql';
import { currencyOptions } from '../../lib/currencies';
import { messageFromError } from '../../lib/errors';
import { CategoryTile } from '../../components/CategoryIcon';
import { PlusIcon } from '../../components/Icons';
import {
  categoryChoices,
  categoryLook,
  followCategory,
  type TripCategory,
} from '../../lib/categories';
import { categoryLabel } from '../../lib/expenseFilters';
import { CategoryDialog } from './Categories';
import { switchLockReason } from '../../lib/expensePermissions';
import { currencySymbol, formatDay, formatMoney, todayIn } from '../../lib/format';
import {
  centsToDecimal,
  convertCents,
  equalShares,
  isValidRate,
  parseCents,
} from '../../lib/money';
import { useTrip } from '../../lib/trip';
import { formFromExpense, type EditableExpense } from './editing';
import { OutOfBudgetSwitch } from './OutOfBudget';
import { AddExpenseDocument, ExchangeRateDocument, UpdateExpenseDocument } from './queries';
import { useMessages } from '../../lib/language';
import { useLayer } from '../../lib/layer';

/** One array for every render, as a new one would read as changed categories. */
const NO_CATEGORIES: readonly TripCategory[] = [];

/** The category field's last choice, which opens New category instead of being one. */
const NEW_CATEGORY = 'new-category…';
const METHODS: SplitMethod[] = ['EQUAL', 'PERCENT', 'EXACT'];
const KINDS = ['shared', 'personal'] as const;

/**
 * M4 · Add expense — Shared | Personal first, then a big amount, split method, live per-person
 * shares and validation hint. A personal expense has no Paid by or split: it's the viewer's alone
 * (§2 · 05 · Mine tab). It starts on Personal from the Mine tab (`startPersonal`), and is the only
 * kind a viewer can add. Given an `expense`, the same form edits it (§2 · 05 · Edit expense),
 * starting from what was saved. Only its payer can switch it between Shared and Personal (an
 * editor, to share it), and making a shared expense personal asks first (§2 · 05 · Switch kind).
 */
export function AddExpenseDialog({
  expense,
  startPersonal = false,
  categories = NO_CATEGORIES,
  onClose,
  onSaved,
}: {
  expense?: (EditableExpense & { id: string }) | null;
  startPersonal?: boolean;
  /** The trip's own categories, offered with the usual five. */
  categories?: readonly TripCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const all = useMessages();
  const t = all.expenses;
  const toast = useToast();
  /** Viewers add personal expenses only, so they get a note instead of the control. */
  const kindFixed = !expense && !canEdit;
  /** Why an edited expense can't switch kind, if it can't. */
  const switchLocked = expense
    ? switchLockReason(expense, {
        viewerId,
        canEdit,
        payerName: (id) => trip.members.find((m) => m.user.id === id)?.user.name,
      })
    : null;
  /** Shared to personal takes it out of everyone's balances, so saving asks first. */
  const [confirming, setConfirming] = useState(false);
  const [personal, setPersonal] = useState(
    expense ? !!expense.personal : startPersonal || !canEdit,
  );
  const members = trip.members.map((m, index) => ({ ...m.user, index }));
  const [start] = useState(() => {
    if (!expense) return null;
    const saved = formFromExpense(
      expense,
      members.map((m) => m.id),
      trip.currency,
    );
    // A personal expense's split is the viewer alone; sharing it starts from everyone, equally.
    return expense.personal
      ? {
          ...saved,
          method: 'EQUAL' as const,
          included: new Set(members.map((m) => m.id)),
          values: {},
          splitOpen: false,
        }
      : saved;
  });
  const [amount, setAmount] = useState(start?.amount ?? '');
  const [description, setDescription] = useState(start?.description ?? '');
  const [paidById, setPaidById] = useState(start?.paidById ?? viewerId);
  const [category, setCategory] = useState(start?.category ?? 'Food');
  // Renamed or deleted by someone while this is open: saving must not bring the old name back.
  const [knownCategories, setKnownCategories] = useState(categories);
  if (categories !== knownCategories) {
    setKnownCategories(categories);
    setCategory(followCategory(category, knownCategories, categories, 'Other'));
  }
  const [method, setMethod] = useState<SplitMethod>(start?.method ?? 'EQUAL');
  const [included, setIncluded] = useState<Set<string>>(
    () => start?.included ?? new Set(members.map((m) => m.id)),
  );
  const [values, setValues] = useState<Record<string, string>>(start?.values ?? {});
  const [date, setDate] = useState(() => start?.date ?? todayIn(trip.timeZone));
  /** Paid in: the trip's currency unless someone picks another. */
  const [currency, setCurrency] = useState(start?.currency ?? trip.currency);
  /** A rate typed over the looked-up one (null = use the day's reference rate); an edit starts from the saved one. */
  const [typedRate, setTypedRate] = useState<string | null>(start?.typedRate ?? null);
  const foreign = currency !== trip.currency;
  const rateQuery = useQuery(ExchangeRateDocument, {
    variables: { tripId: trip.id, currency, date: date || todayIn(trip.timeZone) },
    skip: !foreign,
  });
  const found = foreign ? rateQuery.data?.exchangeRate : null;
  const rate = typedRate ?? found?.rate ?? '';
  const rateOk = !foreign || isValidRate(rate);
  /** The split stays a one-line summary until someone wants to change it (most expenses are "everyone, equally"). */
  const [splitOpen, setSplitOpen] = useState(start?.splitOpen ?? false);
  const [excludeFromBudget, setExcludeFromBudget] = useState(start?.excludeFromBudget ?? false);
  const [add, addState] = useMutation(AddExpenseDocument);
  const [update, updateState] = useMutation(UpdateExpenseDocument);
  const { loading, error } = expense ? updateState : addState;
  // In the address, so Back closes New category and keeps the expense.
  const newCategory = useLayer('category');
  const entered = JSON.stringify([
    personal,
    amount,
    description,
    paidById,
    category,
    method,
    [...included],
    values,
    date,
    currency,
    typedRate,
    excludeFromBudget,
  ]);
  const [untouched] = useState(entered);
  const selects = useRef<HTMLDivElement>(null);

  const totalCents = parseCents(amount) ?? 0;
  const fmt = (cents: number) => formatMoney(cents / 100, currency);
  const tripCents = foreign ? convertCents(totalCents, rate) : totalCents;

  const preview = useMemo(() => {
    if (method === 'EQUAL') {
      const ids = members.filter((m) => included.has(m.id)).map((m) => m.id);
      const shares = equalShares(totalCents, ids.length);
      const byId = new Map(ids.map((id, i) => [id, shares[i]!]));
      return {
        share: (id: string) => (byId.has(id) ? fmt(byId.get(id)!) : '—'),
        valid: ids.length > 0 && totalCents > 0,
        hint: ids.length ? t.each(fmt(shares[ids.length - 1] ?? 0), ids.length) : t.chooseOne,
      };
    }
    const parsed = members.map((m) => parseCents(values[m.id] || '0'));
    const sum = parsed.reduce<number>((a, b) => a + (b ?? 0), 0);
    const anyInvalid = parsed.some((p) => p === null);
    if (method === 'PERCENT') {
      return {
        share: (id: string) => {
          const bp = parseCents(values[id] || '0') ?? 0;
          return bp ? fmt(Math.round((totalCents * bp) / 10000)) : '—';
        },
        valid: !anyInvalid && sum === 10000 && totalCents > 0,
        hint: sum === 10000 ? t.percentOk : t.percentOff(centsToDecimal(sum).replace(/\.00$/, '')),
      };
    }
    return {
      share: () => '',
      valid: !anyInvalid && sum === totalCents && totalCents > 0,
      hint:
        sum === totalCents ? t.sharesOk(fmt(totalCents)) : t.sharesOff(fmt(sum), fmt(totalCents)),
    };
  }, [method, members, included, values, totalCents, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (expense && !expense.personal && personal) setConfirming(true);
    else void save();
  };

  const save = async () => {
    setConfirming(false);
    const splits =
      method === 'EQUAL'
        ? members.filter((m) => included.has(m.id)).map((m) => ({ userId: m.id }))
        : members
            .filter((m) => (parseCents(values[m.id] || '0') ?? 0) > 0)
            .map((m) => ({ userId: m.id, value: values[m.id] }));
    const fields = {
      description,
      category,
      amount: centsToDecimal(totalCents),
      // A personal expense is the viewer's alone: the server sets its payer and split.
      ...(personal
        ? { personal: true }
        : {
            paidById,
            splitMethod: method,
            splits,
            ...(expense?.personal ? { personal: false } : {}),
          }),
      // Noon UTC keeps the calendar day the same in every viewer's time zone.
      spentAt: `${date || todayIn(trip.timeZone)}T12:00:00.000Z`,
      currency,
      // A personal expense isn't in the group budget at all, so it's never left out of it.
      excludeFromBudget: !personal && excludeFromBudget,
      // The rate shown is the rate saved, even if the reference rate moves meanwhile.
      ...(foreign ? { exchangeRate: rate.trim() } : {}),
    };
    try {
      if (expense) await update({ variables: { input: { id: expense.id, ...fields } } });
      else await add({ variables: { input: { tripId: trip.id, ...fields } } });
      onSaved();
    } catch {
      /* rendered below */
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={expense ? t.editExpense : t.newExpense}
      dirty={entered !== untouched}
      wide
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        {kindFixed ? (
          personal && (
            <p className="rounded-card bg-surface-muted px-3.5 py-3 text-[13px] text-ink-secondary">
              <span className="font-semibold text-ink">{t.personalExpense}</span>{' '}
              {t.personalOnlyYou}
            </p>
          )
        ) : (
          <div className="flex flex-col gap-1.5">
            <Segmented
              label={t.expenseType}
              kind="radio"
              value={personal ? 'personal' : 'shared'}
              onChange={(k) => setPersonal(k === 'personal')}
              options={KINDS.map((k) => ({ value: k, label: t.kinds[k] }))}
              disabled={!!switchLocked}
            />
            {switchLocked ? (
              <p className="text-[13px] text-ink-secondary">{switchLocked}</p>
            ) : (
              personal && <p className="text-[13px] text-ink-secondary">{t.personalNote}</p>
            )}
          </div>
        )}
        <label className="flex flex-col items-center gap-1 py-2">
          <span className="text-[13px] font-semibold text-ink-muted">{t.amountIn(currency)}</span>
          <span className="flex max-w-full items-baseline justify-center gap-1">
            <span aria-hidden="true" className="text-[28px] font-bold text-ink-muted">
              {currencySymbol(currency)}
            </span>
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(',', '.'))}
              className="field-sizing-content max-w-full min-w-[4ch] bg-transparent text-center text-[44px] font-bold tracking-[-0.02em] figures outline-none placeholder:text-ink-muted"
              aria-invalid={amount !== '' && parseCents(amount) === null}
              autoFocus={!expense}
            />
          </span>
        </label>
        <SelectField
          label={t.paidIn}
          value={currency}
          onValueChange={(c) => {
            setCurrency(c);
            setTypedRate(null);
          }}
          options={currencyOptions(trip.currency)}
        />
        {foreign && (
          <div className="flex flex-col gap-2 rounded-card bg-surface-muted px-3.5 py-3">
            <label className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold">{t.exchangeRate}</span>
              <span className="ms-auto flex items-center gap-1.5 text-sm figures">
                1 {currency} =
                <input
                  inputMode="decimal"
                  placeholder={rateQuery.loading ? '…' : '0.00'}
                  value={rate}
                  onChange={(e) => setTypedRate(e.target.value.replace(',', '.'))}
                  aria-invalid={rate !== '' && !isValidRate(rate)}
                  aria-describedby="expense-rate-hint"
                  className="h-11 w-28 rounded-control border border-border-input bg-surface px-2 text-end text-sm figures"
                />
                {trip.currency}
              </span>
            </label>
            <p id="expense-rate-hint" className="text-[13px] text-ink-secondary">
              {rateQuery.loading && typedRate === null
                ? t.lookingUp
                : typedRate === null && found
                  ? t.referenceRate(formatDay(found.date))
                  : typedRate === null
                    ? t.noPublishedRate(currency)
                    : t.rateSaved}
              {totalCents > 0 && tripCents !== null && (
                <span className="block font-semibold text-ink figures">
                  {t.countsAs(formatMoney(tripCents / 100, trip.currency))}
                </span>
              )}
            </p>
          </div>
        )}
        <TextField
          label={t.description}
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t.descriptionPlaceholder}
        />
        <div ref={selects} className={`grid grid-cols-1 gap-3 ${personal ? '' : 'sm:grid-cols-2'}`}>
          {!personal && (
            <SelectField
              label={t.colPaidBy}
              value={paidById}
              onValueChange={setPaidById}
              options={members.map((m) => ({
                value: m.id,
                label: m.id === viewerId ? t.you : m.name,
              }))}
            />
          )}
          <SelectField
            label={t.category}
            value={category}
            onValueChange={(c) => (c === NEW_CATEGORY ? newCategory.open('new') : setCategory(c))}
            options={[
              ...categoryChoices(categories, category).map((c) => ({
                value: c,
                label: categoryLabel(c),
                icon: <CategoryTile look={categoryLook(c, categories)} size="sm" />,
              })),
              ...(canEdit
                ? [
                    {
                      value: NEW_CATEGORY,
                      label: all.categories.addOption,
                      icon: (
                        <span className="flex size-6 shrink-0 items-center justify-center">
                          <PlusIcon size={16} />
                        </span>
                      ),
                      action: true,
                    },
                  ]
                : []),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="expense-date" className="text-sm font-semibold">
            {t.date}
          </label>
          <DateField id="expense-date" value={date} onChange={setDate} placeholder={t.today} />
        </div>

        {personal ? null : !splitOpen && method === 'EQUAL' && included.size === members.length ? (
          <div className="flex min-h-14 items-center gap-3 rounded-card bg-surface-muted px-3.5 py-2">
            <span className="flex -space-x-2" aria-hidden="true">
              {members.map((m) => (
                <span key={m.id} className="rounded-full ring-2 ring-surface-muted">
                  <Avatar name={m.name} index={m.index} size="sm" />
                </span>
              ))}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">{t.splitEveryone}</span>
              <span className="text-[13px] text-ink-secondary figures">{preview.hint}</span>
            </span>
            <Button variant="ghost" className="px-3 text-sm" onClick={() => setSplitOpen(true)}>
              {t.change}
            </Button>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 text-sm font-semibold">{t.split}</legend>
            <Segmented
              label={t.splitMethod}
              kind="radio"
              value={method}
              onChange={setMethod}
              options={METHODS.map((m) => ({ value: m, label: t.methods[m] }))}
            />
            <ul className="flex flex-col">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="flex min-h-14 items-center gap-3 border-b border-surface-muted"
                >
                  {method === 'EQUAL' ? (
                    <label className="flex flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-5 accent-accent"
                        checked={included.has(m.id)}
                        onChange={(e) => {
                          const next = new Set(included);
                          if (e.target.checked) next.add(m.id);
                          else next.delete(m.id);
                          setIncluded(next);
                        }}
                      />
                      <Avatar name={m.name} index={m.index} />
                      <span className="flex-1 text-[15px] font-medium">
                        {m.id === viewerId ? t.you : m.name}
                      </span>
                    </label>
                  ) : (
                    <>
                      <Avatar name={m.name} index={m.index} />
                      <span className="flex-1 text-[15px] font-medium">
                        {m.id === viewerId ? t.you : m.name}
                      </span>
                      <label className="flex items-center gap-1.5">
                        <span className="sr-only">
                          {t.valueFor(method === 'PERCENT' ? 'PERCENT' : 'EXACT', m.name)}
                        </span>
                        <input
                          inputMode="decimal"
                          placeholder={method === 'PERCENT' ? '0' : '0.00'}
                          value={values[m.id] ?? ''}
                          onChange={(e) =>
                            setValues({ ...values, [m.id]: e.target.value.replace(',', '.') })
                          }
                          className="h-11 w-24 rounded-control border border-border-input px-2 text-end text-sm figures"
                        />
                        <span className="w-4 text-sm text-ink-muted">
                          {method === 'PERCENT' ? '%' : ''}
                        </span>
                      </label>
                    </>
                  )}
                  {method !== 'EXACT' && (
                    <span className="w-24 text-end text-[15px] font-semibold text-ink-secondary figures">
                      {preview.share(m.id)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p
              className={`text-[13px] ${preview.valid || totalCents === 0 ? 'text-accent-strong' : 'text-negative-ink'}`}
            >
              {preview.hint}
            </p>
          </fieldset>
        )}

        {!personal && (
          <OutOfBudgetSwitch value={excludeFromBudget} onChange={setExcludeFromBudget} />
        )}

        {/* Sticky footer (M4): Save stays in reach however long the split list is. */}
        <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-col gap-2 border-t border-border bg-surface px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {error && (
            <p role="alert" className="text-sm text-negative-ink">
              {messageFromError(error)}
            </p>
          )}
          <Button
            type="submit"
            className="h-13 text-base"
            disabled={
              loading ||
              !(personal ? totalCents > 0 : preview.valid) ||
              !rateOk ||
              !description.trim()
            }
          >
            {loading ? all.common.saving : expense ? t.saveChanges : t.saveExpense}
          </Button>
        </div>
      </form>
      {newCategory.value !== null && canEdit && (
        <CategoryDialog
          tripId={trip.id}
          categories={categories}
          // The menu item that opened it is gone by then: back to the field.
          returnFocus={() => selects.current?.querySelector<HTMLElement>('div:last-child > button')}
          onClose={newCategory.close}
          onSaved={(name) => {
            newCategory.close();
            setCategory(name);
            toast(all.categories.added(name));
          }}
        />
      )}
      {confirming && (
        <ConfirmDialog
          title={t.makePersonalTitle}
          body={t.makePersonalBody}
          confirmLabel={t.makePersonal}
          busy={loading}
          onConfirm={() => void save()}
          onClose={() => setConfirming(false)}
        />
      )}
    </Dialog>
  );
}
