import { useApolloClient } from '@apollo/client/react';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { CaptureTrip } from '../../lib/capture';
import {
  amountOf,
  chooseCurrency,
  chooseTrip,
  type CapturedPayment,
} from '../../lib/capturedPayments';
import { useCaptureStore } from '../../lib/captureStore';
import { rememberedLine } from '../../lib/confirmations';
import {
  fileCaptured,
  undoFiling,
  type DuplicateMatch,
  type Filing,
  type FilingGroup,
} from '../../lib/filing';
import { clearConfirmation } from '../../lib/notifications';
import { formatDateRange, formatMoney, toNumber } from '../../lib/format';
import { removeLater } from '../../lib/removeLater';
import { currencyOptions } from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { ChevronRightIcon } from '../Icons';
import { OptionSheet } from '../Sheet';
import { ErrorBlock } from '../States';
import { Text } from '../Text';
import { useToast } from '../Toast';

/** A date-time format at the destination, or on the phone's clock when the zone is unknown. */
function formatAt(options: Intl.DateTimeFormatOptions, timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat('en-GB', options);
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Today, 13:30", "Yesterday, 18:40", else "Thu 2 May, 13:30", at the destination. */
function whenPaid(postedAt: string, timeZone: string, now = new Date()) {
  const paid = new Date(postedAt);
  const time = formatAt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, timeZone);
  const day = formatAt({ year: 'numeric', month: '2-digit', day: '2-digit' }, timeZone);
  const paidDay = day.format(paid);
  if (paidDay === day.format(now)) return `Today, ${time.format(paid)}`;
  if (paidDay === day.format(new Date(now.getTime() - DAY_MS)))
    return `Yesterday, ${time.format(paid)}`;
  return formatAt(
    {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    },
    timeZone,
  ).format(paid);
}

/** The currencies to offer for an unclear symbol: the ones it could be first, then every other. */
function currencyChoices(p: CapturedPayment, tripCurrency: string) {
  const all = currencyOptions(tripCurrency);
  const likely = p.suggestion.currencies ?? [];
  return [
    ...likely.map((c) => all.find((o) => o.value === c) ?? { value: c, label: c }),
    ...all.filter((o) => !likely.includes(o.value)),
  ];
}

/** A trip to offer in "Which trip?": its name, else its dates. */
const tripLabel = (t: CaptureTrip) => t.name ?? formatDateRange(t.startDate, t.endDate);

/** What a row is asking before it can be filed in one tap, if anything. */
type Question =
  { kind: 'currency'; payment: CapturedPayment } | { kind: 'trip'; payment: CapturedPayment };

/** A row whose filing found a likely duplicate: what it was being filed as, and the match. */
interface Duplicate {
  as: Filing;
  match: DuplicateMatch;
}

/** How many rows show before "Show N more". */
const FIRST_ROWS = 2;

const LABEL: Record<Filing, string> = { personal: 'Personal', shared: 'Shared' };

/** A payment's name in a toast: its merchant, or what it is when the phone couldn't read it. */
const nameOf = (p: CapturedPayment) =>
  p.reason === 'unreadable' ? "the payment we couldn't read" : p.suggestion.description;

/** Can be filed in one tap as its suggestion: read, in a known currency, on this trip alone. */
const ready = (p: CapturedPayment) => p.reason === null && !!p.suggestion.currency;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * To review (rules §2 · 05 · To review, GLOSSARY): payments this phone captured on the trip that
 * aren't expenses yet, at the top of the Mine tab. Each row offers Personal and Shared side by side
 * (always in that order; the suggestion the solid one, with "Suggested: Personal" or "Last time
 * here: Shared" under them), "Not a trip expense" as a quiet text action beside that line (hidden
 * at once and removed after the Undo toast), and opens Add expense filled in from it. The first two rows show,
 * the rest behind "Show N more"; with two or more ready, "Add all as suggested" files them in one
 * go with one Undo. A payment Wallet notified but the phone couldn't read shows only its time and
 * Fill in. Instead of guessing it asks: which currency an unclear symbol is, which trip a payment on
 * overlapping trips' day was for (it shows on each of them until chosen), and, when filing finds a
 * likely duplicate, "Looks like you already added this", naming the expense, with Skip and Add
 * anyway. Nothing shows while none wait; the phone reads them at once, so there's no loading state.
 */
export function ToReview({
  payments,
  failed,
  onRetry,
  captureOn = false,
}: {
  payments: readonly CapturedPayment[];
  failed: boolean;
  onRetry: () => void;
  /** Google Wallet capture is on: the header links to Settings › Payments. */
  captureOn?: boolean;
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const store = useCaptureStore();
  const client = useApolloClient();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Record<string, Duplicate>>({});
  const [asking, setAsking] = useState<Question | null>(null);
  const [expanded, setExpanded] = useState(false);
  /** The trips capture knows (names for "Which trip?"); read when a row asks. */
  const [trips, setTrips] = useState<readonly CaptureTrip[]>([]);
  const overlapping = payments.some((p) => p.tripIds);
  useEffect(() => {
    if (!overlapping) return;
    let live = true;
    store.context().then(
      (c) => live && setTrips(c?.trips ?? []),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [store, overlapping]);

  if (failed)
    return (
      <ErrorBlock
        message="We couldn't read the payments captured on this phone."
        onRetry={onRetry}
      />
    );
  if (payments.length === 0) return null;

  const group: FilingGroup = { payerId: viewerId, memberIds: trip.members.map((m) => m.user.id) };
  /** What a payment is filed as by "Add all as suggested": its suggestion, a viewer's Personal. */
  const suggested = (p: CapturedPayment): Filing =>
    !canEdit || p.suggestion.personal ? 'personal' : 'shared';
  const refresh = () => void client.refetchQueries({ include: 'active' });
  const openExpense = (expenseId: string) =>
    router.push({
      pathname: '/trips/[id]/expenses/[expenseId]',
      params: { id: trip.id, expenseId },
    });

  const fileAs = async (p: CapturedPayment, as: Filing, anyway = false) => {
    const s = p.suggestion;
    if (!s.currency) return;
    setBusy(`${p.id}:${anyway ? 'anyway' : as}`);
    try {
      // The same filing as the confirmation notification's buttons; the trip is known here.
      const filed = await fileCaptured({ client, store }, p, as, { anyway, group });
      if (filed.outcome === 'duplicate') {
        setDuplicates((d) => ({ ...d, [p.id]: { as, match: filed.match } }));
        return;
      }
      void clearConfirmation(p.id);
      toast(`Added ${s.description} as ${LABEL[as]}.`, {
        action: { label: 'View', onPress: () => openExpense(filed.expenseId) },
      });
      refresh();
    } catch {
      toast(`Couldn't add ${s.description}. It stays in To review; try again.`, 'error');
    } finally {
      setBusy(null);
    }
  };

  /** Not a trip expense, Skip: hidden now, removed from the phone once Undo's time is up. */
  const dismiss = (p: CapturedPayment) => {
    const undo = removeLater(p.id, async () => {
      await store.remove(p.id);
      await clearConfirmation(p.id);
    });
    const name = nameOf(p);
    toast(`Removed ${name}.`, {
      action: {
        label: 'Undo',
        onPress: () => {
          if (!undo()) toast(`Couldn't undo: ${name} was already removed.`, 'error');
        },
      },
    });
  };

  const confirmable = payments.filter((p) => ready(p) && !duplicates[p.id]);

  /** Files every payment that is ready as its suggestion; one that seems a duplicate asks. */
  const addAll = async () => {
    setBusy('all');
    const filed: {
      expenseId: string;
      payment: CapturedPayment;
      as: Filing;
      split?: FilingGroup;
    }[] = [];
    let failures = 0;
    for (const p of confirmable) {
      const as = suggested(p);
      try {
        const outcome = await fileCaptured({ client, store }, p, as, { group });
        if (outcome.outcome === 'duplicate')
          setDuplicates((d) => ({ ...d, [p.id]: { as, match: outcome.match } }));
        else {
          filed.push({ expenseId: outcome.expenseId, payment: p, as, split: outcome.split });
          void clearConfirmation(p.id);
        }
      } catch {
        failures++;
      }
    }
    setBusy(null);
    if (filed.length > 0) refresh();
    const failed =
      failures > 0 ? ` Couldn't add ${failures}: they stay in To review; try again.` : '';
    if (filed.length === 0) {
      if (failures > 0)
        toast("Couldn't add the payments. They stay in To review; try again.", 'error');
      return;
    }
    toast(`Added ${plural(filed.length, 'payment', 'payments')} as suggested.${failed}`, {
      action: { label: 'Undo', onPress: () => void undoAll(filed) },
    });
  };

  /** Undo of "Add all as suggested": the same Undo as auto-confirm's, for each filed payment. */
  const undoAll = async (
    filed: { expenseId: string; payment: CapturedPayment; as: Filing; split?: FilingGroup }[],
  ) => {
    const outcomes = await Promise.all(
      filed.map((f) =>
        undoFiling({ client, store }, f.expenseId, {
          payment: f.payment,
          as: f.as,
          split: f.split,
        }),
      ),
    );
    refresh();
    const count = (o: string) => outcomes.filter((x) => x === o).length;
    const undone = count('undone');
    const notes = [
      undone > 0 ? `Put ${plural(undone, 'payment', 'payments')} back in To review.` : '',
      count('changed') > 0 ? `${count('changed')} changed since, so it stays.` : '',
      count('failed') > 0 ? `Couldn't undo ${count('failed')}; check My expenses.` : '',
    ].filter(Boolean);
    toast(notes.join(' '), undone === filed.length ? 'info' : 'error');
  };

  const answer = async (q: Question, value: string) => {
    setBusy(`${q.payment.id}:${q.kind}`);
    try {
      if (q.kind === 'currency') {
        if (!(await chooseCurrency(store, q.payment.id, value))) throw new Error('Gone');
        return;
      }
      if (!(await chooseTrip(store, q.payment.id, value))) throw new Error('Gone');
      const chosen = trips.find((t) => t.id === value);
      if (value !== trip.id && chosen) toast(`Moved to To review on ${tripLabel(chosen)}.`);
    } catch {
      toast("Couldn't change that payment. Try again.", 'error');
    } finally {
      setBusy(null);
    }
  };

  const open = (p: CapturedPayment) =>
    router.push({
      pathname: '/trips/[id]/expenses/add',
      params: { id: trip.id, captured: p.id },
    });

  const shown = expanded ? payments : payments.slice(0, FIRST_ROWS);
  const hidden = payments.length - shown.length;
  const bulk = confirmable.length >= 2;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          To review
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          From Google Wallet on this phone. Only you see these.
        </Text>
        {(bulk || captureOn) && (
          <View style={styles.links}>
            {bulk ? (
              <TextAction
                label="Add all as suggested"
                testID="to-review-add-all"
                disabled={busy !== null}
                busy={busy === 'all'}
                onPress={() => void addAll()}
              />
            ) : (
              <View />
            )}
            {captureOn && (
              <TextAction
                label="Settings"
                accessibilityLabel="Payment settings"
                onPress={() => router.push('/settings')}
              />
            )}
          </View>
        )}
      </View>
      {shown.map((p) => {
        const s = p.suggestion;
        const unread = p.reason === 'unreadable';
        const whichTrip = p.reason === 'overlappingTrips';
        const whichCurrency = !unread && !whichTrip && !s.currency;
        const duplicate = duplicates[p.id];
        const name = unread ? "A payment we couldn't read" : s.description;
        const amount = amountOf(p);
        const when = whenPaid(p.postedAt, trip.timeZone);
        const choices: Filing[] = ready(p)
          ? ['personal', ...(canEdit ? ['shared' as const] : [])]
          : [];
        const why = ready(p) && canEdit ? (rememberedLine(p) ?? 'Suggested: Personal') : null;
        const otherTrips = trips.filter((t) => t.id !== trip.id && p.tripIds?.includes(t.id));
        const disabled = busy !== null;
        return (
          <View key={p.id} style={styles.item}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                [name, amount, when].filter(Boolean).join(', ') + '. Opens Add expense'
              }
              onPress={() => open(p)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="strong" numberOfLines={2}>
                  {name}
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  {when}
                </Text>
                {unread && (
                  <Text variant="meta" color={colors.attentionInk}>
                    Fill in the amount and where you paid.
                  </Text>
                )}
                {whichTrip && (
                  <Text variant="meta" color={colors.attentionInk}>
                    {otherTrips.length > 0
                      ? `Paid on a day this trip shares with ${otherTrips.map(tripLabel).join(', ')}. Which trip?`
                      : 'Paid on a day your trips overlap. Which trip?'}
                  </Text>
                )}
                {whichCurrency && (
                  <Text variant="meta" color={colors.attentionInk}>
                    Which currency? The symbol fits more than one.
                  </Text>
                )}
              </View>
              {amount ? (
                <Text variant="strong" style={styles.amount}>
                  {amount}
                </Text>
              ) : null}
              <ChevronRightIcon size={18} color={colors.inkMuted} />
            </Pressable>
            {duplicate ? (
              <View style={styles.ask} accessibilityLiveRegion="polite">
                <Text variant="strong" color={colors.attentionInk}>
                  Looks like you already added this
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  {matchLine(duplicate.match, viewerId)}
                </Text>
                <View style={styles.actions}>
                  <Button
                    variant="secondary"
                    label="Skip"
                    accessibilityLabel={`Skip ${s.description}`}
                    disabled={disabled}
                    onPress={() => dismiss(p)}
                    style={styles.action}
                  />
                  <Button
                    variant="secondary"
                    label="Add anyway"
                    testID="to-review-add-anyway"
                    busy={busy === `${p.id}:anyway`}
                    disabled={disabled}
                    onPress={() => void fileAs(p, duplicate.as, true)}
                    style={styles.action}
                  />
                </View>
              </View>
            ) : (
              <>
                <View style={styles.actions}>
                  {whichCurrency && (
                    <Button
                      variant="secondary"
                      label="Choose currency"
                      busy={busy === `${p.id}:currency`}
                      disabled={disabled}
                      onPress={() => setAsking({ kind: 'currency', payment: p })}
                      style={styles.action}
                    />
                  )}
                  {whichTrip && (
                    <Button
                      variant="secondary"
                      label="Choose trip"
                      busy={busy === `${p.id}:trip`}
                      disabled={disabled}
                      onPress={() => setAsking({ kind: 'trip', payment: p })}
                      style={styles.action}
                    />
                  )}
                  {unread && (
                    <Button
                      variant="secondary"
                      label="Fill in"
                      disabled={disabled}
                      onPress={() => open(p)}
                      style={styles.action}
                    />
                  )}
                  {choices.map((as) => (
                    <Button
                      key={as}
                      variant={suggested(p) === as ? 'primary' : 'secondary'}
                      label={LABEL[as]}
                      testID={`to-review-${as}`}
                      accessibilityHint={suggested(p) === as ? 'Suggested' : undefined}
                      busy={busy === `${p.id}:${as}`}
                      disabled={disabled}
                      onPress={() => void fileAs(p, as)}
                      style={styles.action}
                    />
                  ))}
                </View>
                <View style={styles.foot}>
                  <Text variant="meta" color={colors.inkMuted} style={styles.why}>
                    {why ?? ''}
                  </Text>
                  <TextAction
                    label="Not a trip expense"
                    tone="quiet"
                    disabled={disabled}
                    onPress={() => dismiss(p)}
                  />
                </View>
              </>
            )}
          </View>
        );
      })}
      {hidden > 0 && (
        <View style={styles.more}>
          <TextAction label={`Show ${hidden} more`} onPress={() => setExpanded(true)} />
        </View>
      )}
      {asking?.kind === 'currency' && (
        <OptionSheet
          title="Which currency?"
          value={null}
          options={currencyChoices(asking.payment, trip.currency)}
          onPick={(c) => void answer(asking, c)}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.kind === 'trip' && (
        <OptionSheet
          title="Which trip?"
          value={null}
          options={trips
            .filter((t) => asking.payment.tripIds?.includes(t.id))
            .map((t) => ({
              value: t.id,
              label: tripLabel(t),
              detail: formatDateRange(t.startDate, t.endDate),
            }))}
          onPick={(id) => void answer(asking, id)}
          onClose={() => setAsking(null)}
        />
      )}
    </View>
  );
}

/** "Matches “Coffee”, €23.40, paid by you." The expense a likely duplicate matched. */
function matchLine(match: DuplicateMatch, viewerId: string) {
  const who = match.paidBy.id === viewerId ? 'you' : match.paidBy.name;
  const money = formatMoney(toNumber(match.amount), match.currency);
  return `Matches “${match.description}”, ${money}, paid by ${who}, on this day.`;
}

/** A 44px text button: the quiet actions (Not a trip expense, Show more, Settings, Add all). */
function TextAction({
  label,
  onPress,
  tone = 'accent',
  disabled,
  busy,
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  /** `quiet`: an action with Undo (Not a trip expense), in secondary ink, never red. */
  tone?: 'accent' | 'quiet';
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      testID={testID}
      onPress={onPress}
      hitSlop={{ left: space.s, right: space.s }}
      style={({ pressed }) => [styles.textAction, pressed && styles.textActionPressed]}
    >
      <Text
        variant="ui"
        color={off ? colors.inkMuted : tone === 'quiet' ? colors.inkSecondary : colors.accentStrong}
        style={styles.bold}
      >
        {busy ? `${label}…` : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.s,
    paddingVertical: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { gap: 2, paddingHorizontal: space.m },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  item: {
    gap: space.s,
    paddingHorizontal: space.m,
    paddingTop: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s },
  pressed: { backgroundColor: colors.surfaceMuted },
  amount: { fontFamily: font.bold, fontVariant: ['tabular-nums'] },
  // Personal | Shared on one line at every text size: two equal buttons.
  actions: { flexDirection: 'row', gap: space.s },
  action: { flex: 1, minHeight: TOUCH, paddingHorizontal: space.s },
  ask: { gap: space.xs },
  // The row's meta line: why the suggestion, and the quiet dismiss on the right; at large text
  // sizes the dismiss wraps under it, so neither breaks mid-word.
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: space.s,
  },
  why: { flexGrow: 1, flexBasis: 120 },
  more: {
    alignItems: 'center',
    paddingHorizontal: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  textAction: { minHeight: TOUCH, justifyContent: 'center' },
  textActionPressed: { opacity: 0.7 },
  bold: { fontFamily: font.bold },
});
