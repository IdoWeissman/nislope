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
import { fileCapturedPayment, type Filing } from '../../lib/filing';
import { clearConfirmation } from '../../lib/notifications';
import { formatDateRange } from '../../lib/format';
import { currencyOptions } from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, radius, space } from '../../theme/tokens';
import { Button } from '../Button';
import { ChevronRightIcon } from '../Icons';
import { OptionSheet } from '../Sheet';
import { ErrorBlock } from '../States';
import { Text } from '../Text';
import { useToast } from '../Toast';

/** "Thu 2 May, 13:30" at the destination. */
function whenPaid(postedAt: string, timeZone: string) {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(new Date(postedAt));
  } catch {
    return new Intl.DateTimeFormat('en-GB', options).format(new Date(postedAt));
  }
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

/**
 * To review (rules §2 · 05 · To review, GLOSSARY): payments this phone captured on the trip that
 * aren't expenses yet, at the top of the Mine tab. Each row offers Shared (members who can add
 * shared expenses), Personal and Not a trip expense, and opens Add expense filled in from it.
 * A payment Wallet notified but the phone couldn't read shows only its time and opens an empty
 * form on that day. Instead of guessing it asks: which currency an unclear symbol is, which trip
 * a payment on overlapping trips' day was for (it shows on each of them until chosen), and, when
 * filing finds a likely duplicate, "Looks like you already added this" with Skip and Add anyway.
 * Nothing shows while none wait; the phone reads them at once, so there's no loading state.
 */
export function ToReview({
  payments,
  failed,
  onRetry,
}: {
  payments: readonly CapturedPayment[];
  failed: boolean;
  onRetry: () => void;
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const store = useCaptureStore();
  const client = useApolloClient();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  /** Rows whose filing found a likely duplicate, with what they were being filed as. */
  const [duplicates, setDuplicates] = useState<Record<string, Filing>>({});
  const [asking, setAsking] = useState<Question | null>(null);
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

  const fileAs = async (p: CapturedPayment, as: Filing, anyway = false) => {
    const s = p.suggestion;
    if (!s.currency) return;
    setBusy(`${p.id}:${anyway ? 'anyway' : as}`);
    try {
      // The same filing as the confirmation notification's buttons; the trip is known here.
      const outcome = await fileCapturedPayment({ client, store }, p, as, {
        anyway,
        group: { payerId: viewerId, memberIds: trip.members.map((m) => m.user.id) },
      });
      if (outcome === 'duplicate') {
        setDuplicates((d) => ({ ...d, [p.id]: as }));
        return;
      }
      void clearConfirmation(p.id);
      toast(`Added ${s.description} as ${as}.`);
      void client.refetchQueries({ include: 'active' });
    } catch {
      toast(`Couldn't add ${s.description}. It stays in To review; try again.`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const dismiss = (p: CapturedPayment) =>
    void store.remove(p.id).then(() => clearConfirmation(p.id));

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

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          To review
        </Text>
        <Text variant="meta" color={colors.inkMuted}>
          Paid with Google Wallet on this phone. Only you see these until you add them.
        </Text>
      </View>
      {payments.map((p) => {
        const s = p.suggestion;
        const unread = p.reason === 'unreadable';
        const whichTrip = p.reason === 'overlappingTrips';
        const whichCurrency = !unread && !whichTrip && !s.currency;
        const duplicate = duplicates[p.id];
        const name = unread ? "A payment we couldn't read" : s.description;
        const amount = amountOf(p);
        const when = whenPaid(p.postedAt, trip.timeZone);
        const ready = p.reason === null && !!s.currency;
        const choices: { as: Filing; label: string }[] = ready
          ? [
              { as: 'personal' as const, label: 'Personal' },
              ...(canEdit ? [{ as: 'shared' as const, label: 'Shared' }] : []),
            ].sort(
              (a, b) =>
                Number((b.as === 'personal') === s.personal) -
                Number((a.as === 'personal') === s.personal),
            )
          : [];
        const otherTrips = trips.filter((t) => t.id !== trip.id && p.tripIds?.includes(t.id));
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
                    Open it to fill in the amount and where you paid.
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
                  An expense of {amount} on this day is already in Mine.
                </Text>
                <View style={styles.actions}>
                  <Button
                    variant="secondary"
                    label="Skip"
                    disabled={busy !== null}
                    onPress={() => dismiss(p)}
                    style={styles.action}
                  />
                  <Button
                    variant="secondary"
                    label="Add anyway"
                    testID="to-review-add-anyway"
                    busy={busy === `${p.id}:anyway`}
                    disabled={busy !== null}
                    onPress={() => void fileAs(p, duplicate, true)}
                    style={styles.action}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.actions}>
                {whichCurrency && (
                  <Button
                    variant="secondary"
                    label="Choose currency"
                    busy={busy === `${p.id}:currency`}
                    disabled={busy !== null}
                    onPress={() => setAsking({ kind: 'currency', payment: p })}
                    style={styles.action}
                  />
                )}
                {whichTrip && (
                  <Button
                    variant="secondary"
                    label="Choose trip"
                    busy={busy === `${p.id}:trip`}
                    disabled={busy !== null}
                    onPress={() => setAsking({ kind: 'trip', payment: p })}
                    style={styles.action}
                  />
                )}
                {choices.map((c) => (
                  <Button
                    key={c.label}
                    variant="secondary"
                    label={c.label}
                    testID={`to-review-${c.as}`}
                    busy={busy === `${p.id}:${c.as}`}
                    disabled={busy !== null}
                    onPress={() => void fileAs(p, c.as)}
                    style={styles.action}
                  />
                ))}
                <Button
                  variant="destructive"
                  label="Not a trip expense"
                  disabled={busy !== null}
                  onPress={() => dismiss(p)}
                  style={styles.action}
                />
              </View>
            )}
          </View>
        );
      })}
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
  item: {
    gap: space.s,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s },
  pressed: { backgroundColor: colors.surfaceMuted },
  amount: { fontFamily: font.bold, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  ask: { gap: space.xs },
  action: { paddingHorizontal: space.m },
});
