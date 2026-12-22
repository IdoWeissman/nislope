import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { CategoryTile } from './CategoryIcon';
import { CategorySheet } from './expenses/CategorySheet';
import { CheckIcon } from './Icons';
import { PickerField } from './PickerField';
import { Segmented } from './Segmented';
import { ConfirmSheet } from './Sheet';
import { SwitchRow } from './Switch';
import { Text } from './Text';
import { TextField } from './TextField';
import { useToast } from './Toast';
import { graphql } from '../gql';
import { messageFromError } from '../lib/errors';
import { NewExpenseDocument } from '../lib/expenseDocuments';
import { splitPreview, splitsFor, type SplitMethod } from '../lib/expenses';
import { currencySymbol, formatDay, formatMoney, todayIn } from '../lib/format';
import { dateOptions } from '../lib/pickers';
import {
  categoryChoices,
  followCategory,
  categoryLook,
  centsToDecimal,
  convertCents,
  currencyOptions,
  formFromExpense,
  isValidRate,
  parseCents,
  switchLockReason,
  type EditableExpense,
} from '../lib/shared';
import type { Suggestion } from '../lib/capture';
import { useTrip } from '../lib/trip';
import { useTripCategories } from '../lib/tripCategories';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { useMessages } from '../lib/language';
import { categoryLabel } from '../../../web/src/lib/expenseFilters';

export const ChangeExpenseDocument = graphql(`
  mutation ChangeExpense($input: UpdateExpenseInput!) {
    updateExpense(input: $input) {
      id
    }
  }
`);

/** The day's reference rate into the trip's currency (null when none is published). */
export const ExpenseRateDocument = graphql(`
  query ExpenseRate($tripId: ID!, $currency: String!, $date: Date) {
    exchangeRate(tripId: $tripId, currency: $currency, date: $date) {
      rate
      date
    }
  }
`);

const KINDS: { value: 'shared' | 'personal'; label: string }[] = [
  { value: 'shared', label: 'Shared' },
  { value: 'personal', label: 'Personal' },
];
const METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'EQUAL', label: 'Equally' },
  { value: 'PERCENT', label: 'Percent' },
  { value: 'EXACT', label: 'Exact' },
];

/**
 * Add expense and Edit expense on the phone (one form; an `expense` makes it an edit that starts
 * from what was saved: the split as entered and the saved rate).
 *
 * Add expense on the phone (rules M1–M4 · Add expense): a full-screen form with the big amount,
 * description, paid by, category and date, then the split, a one-line summary ("Split equally,
 * everyone") until **Change** opens Equally / Percent / Exact with live shares and a hint that
 * says when they add up. Save stays at the bottom.
 *
 * It opens with Shared | Personal (rules §2 · 05): a personal expense is the viewer's alone, so
 * Paid by and the split are hidden. It starts on Personal from the Mine tab (`startPersonal`) and
 * is Personal only for viewers. On an edit only the payer can switch the kind (an editor, to share
 * it), and making a shared expense personal asks first (rules §2 · 05 · Switch kind).
 */
export function ExpenseForm({
  expense,
  startPersonal = false,
  prefill,
  onSaved,
  onSavedFailed,
}: {
  expense?: (EditableExpense & { id: string }) | null;
  startPersonal?: boolean;
  /**
   * A new expense's starting values (a captured payment's suggestion, from To review); the form's
   * usual defaults for any left out.
   */
  prefill?: Partial<Suggestion>;
  /** After a successful save, before the form closes, with what it was saved as. */
  onSaved?: (saved: { personal: boolean; category: string }) => Promise<void>;
  /** The toast when `onSaved` fails (the expense itself is saved, so it never says it wasn't). */
  onSavedFailed?: string;
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const all = useMessages();
  const t = all.expenses;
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
    expense ? !!expense.personal : (prefill?.personal ?? startPersonal) || !canEdit,
  );
  const client = useApolloClient();
  const toast = useToast();
  const members = trip.members.map((m, index) => ({ ...m.user, index }));
  const memberIds = members.map((m) => m.id);
  const [start] = useState(() => {
    if (!expense) return null;
    const saved = formFromExpense(expense, memberIds, trip.currency);
    // A personal expense's split is the viewer alone; sharing it starts from everyone, equally.
    return expense.personal
      ? {
          ...saved,
          method: 'EQUAL' as const,
          included: new Set(memberIds),
          values: {},
          splitOpen: false,
        }
      : saved;
  });
  const [amount, setAmount] = useState(start?.amount ?? prefill?.amount ?? '');
  const [description, setDescription] = useState(start?.description ?? prefill?.description ?? '');
  const [paidById, setPaidById] = useState(start?.paidById ?? viewerId);
  const [category, setCategory] = useState<string>(start?.category ?? prefill?.category ?? 'Food');
  const [date, setDate] = useState(() => start?.date ?? prefill?.date ?? todayIn(trip.timeZone));
  /** Paid in: the trip's currency unless someone picks another. */
  const [currency, setCurrency] = useState(start?.currency ?? prefill?.currency ?? trip.currency);
  /** A rate typed over the looked-up one (null = use the day's reference rate); an edit starts from the saved one. */
  const [typedRate, setTypedRate] = useState<string | null>(start?.typedRate ?? null);
  const [method, setMethod] = useState<SplitMethod>(start?.method ?? 'EQUAL');
  const [included, setIncluded] = useState<Set<string>>(
    () => start?.included ?? new Set(memberIds),
  );
  const [values, setValues] = useState<Record<string, string>>(start?.values ?? {});
  const [splitOpen, setSplitOpen] = useState(start?.splitOpen ?? false);
  const [excludeFromBudget, setExcludeFromBudget] = useState(start?.excludeFromBudget ?? false);
  const [tried, setTried] = useState(false);
  const [add, addState] = useMutation(NewExpenseDocument);
  const [update, updateState] = useMutation(ChangeExpenseDocument);
  const loading = (expense ? updateState : addState).loading;
  // Until the trip's own categories arrive (or if they can't), the usual five are there to choose.
  const loadedCategories = useTripCategories(trip.id).categories;
  const own = loadedCategories ?? [];
  // Renamed or deleted by someone while this is open: saving must not bring the old name back.
  const [knownCategories, setKnownCategories] = useState(loadedCategories);
  if (loadedCategories && loadedCategories !== knownCategories) {
    setKnownCategories(loadedCategories);
    setCategory(followCategory(category, knownCategories ?? [], loadedCategories, 'Other'));
  }
  const [addingCategory, setAddingCategory] = useState(false);
  const categories = categoryChoices(own, category).map((c) => ({
    value: c,
    label: categoryLabel(c),
    icon: <CategoryTile look={categoryLook(c, own)} size="sm" />,
  }));

  const foreign = currency !== trip.currency;
  const rateQuery = useQuery(ExpenseRateDocument, {
    variables: { tripId: trip.id, currency, date },
    skip: !foreign,
  });
  const found = foreign ? rateQuery.data?.exchangeRate : null;
  const rate = typedRate ?? found?.rate ?? '';
  const rateOk = !foreign || isValidRate(rate);
  const currencies = useMemo(() => currencyOptions(trip.currency), [trip.currency]);

  const totalCents = parseCents(amount) ?? 0;
  const tripCents = foreign ? convertCents(totalCents, rate) : totalCents;
  const amountInvalid = amount !== '' && parseCents(amount) === null;
  const preview = useMemo(
    () =>
      splitPreview({
        method,
        memberIds,
        included,
        values,
        totalCents,
        currency,
      }),
    // memberIds follows trip.members
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [method, included, values, totalCents, currency, trip.members],
  );
  const nameOf = (m: { id: string; name: string }) => (m.id === viewerId ? t.you : m.name);
  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/expenses', params: { id: trip.id } });

  function submit() {
    setTried(true);
    if (!(personal ? totalCents > 0 : preview.valid) || !rateOk || !description.trim()) return;
    if (expense && !expense.personal && personal) setConfirming(true);
    else void save();
  }

  async function save() {
    setConfirming(false);
    const fields = {
      description: description.trim(),
      category,
      amount: centsToDecimal(totalCents),
      // A personal expense is the viewer's alone: the server sets its payer and split.
      ...(personal
        ? { personal: true }
        : {
            paidById,
            splitMethod: method,
            splits: splitsFor(method, memberIds, included, values),
            ...(expense?.personal ? { personal: false } : {}),
          }),
      // Noon UTC keeps the calendar day the same in every viewer's time zone (as the web).
      spentAt: `${date}T12:00:00.000Z`,
      currency,
      // A personal expense isn't in the group budget at all, so it's never left out of it.
      excludeFromBudget: !personal && excludeFromBudget,
      // The rate shown is the rate saved, even if the reference rate moves meanwhile.
      ...(foreign ? { exchangeRate: rate.trim() } : {}),
    };
    try {
      if (expense) await update({ variables: { input: { id: expense.id, ...fields } } });
      else await add({ variables: { input: { tripId: trip.id, ...fields } } });
    } catch (err) {
      toast(messageFromError(err, t.app.saveFailed), 'error');
      return;
    }
    // Saved: whatever fails from here on must not invite saving it a second time.
    let note: string | null = null;
    try {
      await onSaved?.({ personal, category });
    } catch {
      note = onSavedFailed ?? null;
    }
    await client.refetchQueries({ include: 'active' }).catch(() => undefined);
    if (note) toast(note, 'error');
    else toast(expense ? t.updated : t.added);
    back();
  }

  const summary = !splitOpen && method === 'EQUAL' && included.size === members.length;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          testID="expense-cancel"
          onPress={back}
          style={styles.headBtn}
        >
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            {all.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {expense ? t.editExpense : t.newExpense}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {kindFixed ? (
          personal && (
            <View style={styles.note}>
              <Text variant="meta" color={colors.inkSecondary}>
                <Text variant="meta" style={styles.bold}>
                  {t.personalExpense}
                </Text>{' '}
                {t.personalOnlyYou}
              </Text>
            </View>
          )
        ) : (
          <View style={{ gap: space.xs }}>
            <Segmented
              label={t.expenseType}
              kind="radio"
              value={personal ? 'personal' : 'shared'}
              onChange={(k) => setPersonal(k === 'personal')}
              options={KINDS.map((k) => ({ value: k.value, label: t.kinds[k.value] }))}
              disabled={!!switchLocked}
            />
            {switchLocked ? (
              <Text variant="meta" color={colors.inkSecondary}>
                {switchLocked}
              </Text>
            ) : (
              personal && (
                <Text variant="meta" color={colors.inkSecondary}>
                  {t.personalNote}
                </Text>
              )
            )}
          </View>
        )}
        <View style={styles.amountWrap}>
          <Text variant="meta" color={colors.inkMuted} style={styles.semibold} nativeID="amount">
            Amount ({currency})
          </Text>
          <View style={styles.amountRow}>
            <Text color={colors.inkMuted} style={styles.symbol}>
              {currencySymbol(currency)}
            </Text>
            <TextInput
              testID="expense-amount"
              accessibilityLabel={t.app.amountIn(currency)}
              aria-labelledby="amount"
              aria-invalid={amountInvalid}
              value={amount}
              onChangeText={(v) => setAmount(v.replace(',', '.'))}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.inkMuted}
              selectionColor={colors.accent}
              autoFocus={!expense && !prefill?.amount}
              style={[
                styles.amount,
                // Grows with the figure, so the currency symbol stays beside it (44px digits).
                { width: Math.min(280, Math.max(120, (amount.length || 4) * 28)) },
                amountInvalid && { color: colors.negativeInk },
              ]}
            />
          </View>
          {(amountInvalid || (tried && totalCents === 0)) && (
            <Text variant="meta" color={colors.negativeInk} accessibilityLiveRegion="polite">
              {amountInvalid ? t.app.amountInvalid : t.app.amountEmpty}
            </Text>
          )}
        </View>

        <PickerField
          label={t.paidIn}
          value={currency}
          options={currencies}
          onChange={(c) => {
            setCurrency(c);
            setTypedRate(null);
          }}
        />
        {foreign && (
          <View style={styles.rate}>
            <View style={styles.rateRow}>
              <Text variant="ui" style={[styles.semibold, { flexShrink: 1 }]} nativeID="rate">
                {t.exchangeRate}
              </Text>
              <View style={styles.rateField}>
                <Text numberOfLines={1}>1 {currency} =</Text>
                <TextInput
                  testID="expense-rate"
                  accessibilityLabel={t.app.rateLabel(trip.currency, currency)}
                  aria-labelledby="rate"
                  aria-invalid={rate !== '' && !isValidRate(rate)}
                  value={rate}
                  onChangeText={(v) => setTypedRate(v.replace(',', '.'))}
                  keyboardType="decimal-pad"
                  placeholder={rateQuery.loading ? '…' : '0.00'}
                  placeholderTextColor={colors.inkMuted}
                  selectionColor={colors.accent}
                  style={[styles.value, { backgroundColor: colors.surface }]}
                />
                <Text numberOfLines={1}>{trip.currency}</Text>
              </View>
            </View>
            <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
              {rateQuery.loading && typedRate === null
                ? t.lookingUp
                : typedRate === null && found
                  ? t.referenceRate(formatDay(found.date))
                  : typedRate === null
                    ? t.noPublishedRate(currency)
                    : t.rateSaved}
            </Text>
            {totalCents > 0 && tripCents !== null && (
              <Text variant="meta" style={styles.semibold}>
                Counts as {formatMoney(tripCents / 100, trip.currency)} in the trip’s totals.
              </Text>
            )}
            {tried && !rateOk && (
              <Text variant="meta" color={colors.negativeInk}>
                {t.app.rateInvalid}
              </Text>
            )}
          </View>
        )}

        <TextField
          testID="expense-description"
          label={t.description}
          value={description}
          onChangeText={setDescription}
          placeholder={t.app.descriptionPlaceholder}
          error={tried && !description.trim() ? t.app.descriptionEmpty : null}
        />
        <View style={styles.pair}>
          {!personal && (
            <View style={styles.half}>
              <PickerField
                label={t.colPaidBy}
                value={paidById}
                options={members.map((m) => ({ value: m.id, label: nameOf(m) }))}
                onChange={setPaidById}
              />
            </View>
          )}
          <View style={styles.half}>
            <PickerField
              label={t.category}
              value={category}
              options={categories}
              onChange={setCategory}
              action={
                canEdit
                  ? { label: all.categories.addOption, onPress: () => setAddingCategory(true) }
                  : undefined
              }
            />
          </View>
        </View>
        <PickerField
          label={t.date}
          value={date}
          options={dateOptions(trip.startDate, trip.endDate, date)}
          onChange={setDate}
        />

        {personal ? null : summary ? (
          <View style={styles.summary}>
            <View style={styles.stack} accessibilityElementsHidden>
              {members.map((m) => (
                <Avatar
                  key={m.id}
                  name={m.name}
                  index={m.index}
                  size={28}
                  ring={colors.surfaceMuted}
                />
              ))}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="ui" style={styles.semibold}>
                {t.splitEveryone}
              </Text>
              <Text variant="meta" color={colors.inkSecondary}>
                {preview.hint}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.app.changeSplit}
              onPress={() => setSplitOpen(true)}
              style={styles.change}
            >
              <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
                {t.change}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: space.s + 2 }}>
            <Text variant="strong" accessibilityRole="header">
              {t.split}
            </Text>
            <Segmented
              label={t.splitMethod}
              kind="radio"
              value={method}
              onChange={setMethod}
              options={METHODS.map((x) => ({ value: x.value, label: t.methods[x.value] }))}
            />
            <View>
              {members.map((m) => {
                const on = included.has(m.id);
                return method === 'EQUAL' ? (
                  <Pressable
                    key={m.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={nameOf(m)}
                    onPress={() => {
                      const next = new Set(included);
                      if (on) next.delete(m.id);
                      else next.add(m.id);
                      setIncluded(next);
                    }}
                    style={styles.member}
                  >
                    <View style={[styles.box, on && styles.boxOn]}>
                      {on && <CheckIcon size={14} color={colors.surface} strokeWidth={3} />}
                    </View>
                    <Avatar name={m.name} index={m.index} />
                    <Text style={{ flex: 1 }}>{nameOf(m)}</Text>
                    <Text style={styles.share}>{preview.share(m.id)}</Text>
                  </Pressable>
                ) : (
                  <View key={m.id} style={styles.member}>
                    <Avatar name={m.name} index={m.index} />
                    <Text style={{ flex: 1 }}>{nameOf(m)}</Text>
                    <TextInput
                      accessibilityLabel={t.valueFor(
                        method === 'PERCENT' ? 'PERCENT' : 'EXACT',
                        m.name,
                      )}
                      value={values[m.id] ?? ''}
                      onChangeText={(v) => setValues({ ...values, [m.id]: v.replace(',', '.') })}
                      keyboardType="decimal-pad"
                      placeholder={method === 'PERCENT' ? '0' : '0.00'}
                      placeholderTextColor={colors.inkMuted}
                      selectionColor={colors.accent}
                      style={styles.value}
                    />
                    <Text color={colors.inkMuted} style={{ width: 14 }}>
                      {method === 'PERCENT' ? '%' : ''}
                    </Text>
                    {method === 'PERCENT' && (
                      <Text style={styles.share}>{preview.share(m.id)}</Text>
                    )}
                  </View>
                );
              })}
            </View>
            <Text
              variant="meta"
              accessibilityLiveRegion="polite"
              color={preview.valid || totalCents === 0 ? colors.accentStrong : colors.negativeInk}
              style={styles.semibold}
            >
              {preview.hint}
            </Text>
          </View>
        )}
        {!personal && (
          <SwitchRow
            title={t.leaveOut}
            description={t.leaveOutHint}
            value={excludeFromBudget}
            onChange={setExcludeFromBudget}
            testID="expense-out-of-budget"
          />
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={loading ? all.common.saving : expense ? t.saveChanges : t.saveExpense}
          busy={loading}
          disabled={tried && (!preview.valid || !rateOk || !description.trim())}
          onPress={submit}
        />
      </View>
      {addingCategory && (
        <CategorySheet
          tripId={trip.id}
          categories={own}
          onClose={() => setAddingCategory(false)}
          onSaved={(name) => {
            setAddingCategory(false);
            setCategory(name);
            toast(all.categories.added(name));
          }}
        />
      )}
      {confirming && (
        <ConfirmSheet
          title={t.makePersonalTitle}
          body={t.makePersonalBody}
          confirmLabel={t.makePersonal}
          busy={loading}
          busyLabel={all.common.saving}
          onConfirm={() => void save()}
          onClose={() => setConfirming(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m + 4 },
  amountWrap: { alignItems: 'center', gap: space.xs, paddingVertical: space.s },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  symbol: { fontFamily: font.bold, fontSize: text.numeral },
  amount: {
    textAlign: 'center',
    fontFamily: font.bold,
    fontSize: text.boardSm,
    letterSpacing: -0.9,
    color: colors.ink,
    padding: 0,
  },
  pair: { flexDirection: 'row', gap: space.s + 4 },
  rate: {
    gap: space.xs,
    padding: space.m - 2,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  // Wraps under the label when large text doesn't leave room beside it (rules §1.6).
  rateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  rateField: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
  half: { flex: 1, minWidth: 0 },
  note: {
    paddingHorizontal: space.m - 2,
    paddingVertical: space.m - 4,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  summary: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingLeft: space.m - 2,
    paddingRight: space.xs,
    paddingVertical: space.s,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  stack: { flexDirection: 'row', paddingRight: 8 },
  change: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.m - 4 },
  member: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  share: { width: 84, textAlign: 'right', fontFamily: font.semibold, color: colors.inkSecondary },
  value: {
    width: 96,
    height: TOUCH,
    paddingHorizontal: space.s,
    textAlign: 'right',
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    fontFamily: font.regular,
    fontSize: text.body,
    color: colors.ink,
  },
  footer: {
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
