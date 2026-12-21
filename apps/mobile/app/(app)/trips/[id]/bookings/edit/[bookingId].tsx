import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { BookingForm } from '../../../../../../src/components/BookingForm';
import { Button } from '../../../../../../src/components/Button';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { useToast } from '../../../../../../src/components/Toast';
import { graphql } from '../../../../../../src/gql';
import { EditBookingDocument } from '../../../../../../src/lib/bookingMutations';
import { messageFromError } from '../../../../../../src/lib/errors';
import {
  formProblems,
  formStateFrom,
  toBookingInput,
  type BookingDraft,
  type BookingFormState,
} from '../../../../../../src/lib/shared';
import { useTrip } from '../../../../../../src/lib/trip';
import { useMessages } from '../../../../../../src/lib/language';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';

const BookingToEditDocument = graphql(`
  query BookingToEdit($id: ID!, $bookingId: ID!) {
    trip(id: $id) {
      id
      booking(id: $bookingId) {
        id
        type
        title
        provider
        confirmationCode
        bookingUrl
        startLocal
        endLocal
        timeZone
        location
        address
        price
        currency
        travellers
        notes
        carRental {
          dropOffLocation
          dropOffAddress
          car
          gearbox
          drivers {
            id
            name
          }
          fuelPolicy
          insurance
          pickUpInstructions
        }
        segments {
          id
          carrier
          number
          fromCode
          fromName
          toCode
          toName
          departLocal
          arriveLocal
          departTz
          arriveTz
        }
      }
    }
  }
`);

/** Edit a booking (rules §2 · 09 Edit, M1–M4 · App booking detail): the add form, filled in. */
export default function EditBookingScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { trip } = useTrip();
  const msgs = useMessages();
  const m = msgs.bookings;
  const client = useApolloClient();
  const toast = useToast();
  const { data, loading, error, refetch } = useQuery(BookingToEditDocument, {
    variables: { id: trip.id, bookingId },
    fetchPolicy: 'network-only',
  });
  const [form, setForm] = useState<BookingFormState | null>(null);
  const [save, { loading: saving }] = useMutation(EditBookingDocument);
  const booking = data?.trip?.booking;
  // The form starts from the booking once it has loaded, then holds the edits.
  const f =
    form ??
    (booking
      ? formStateFrom(
          {
            ...(booking as unknown as Partial<BookingDraft>),
            type: booking.type,
            title: booking.title,
          },
          trip.currency,
          trip.members.map((m) => m.user),
        )
      : null);

  async function submit() {
    if (!f || !booking) return;
    try {
      await save({ variables: { id: booking.id, input: toBookingInput(f) } });
      await client.refetchQueries({ include: 'active' });
      toast(m.detail.updated);
      done();
    } catch (err) {
      toast(messageFromError(err, m.app.saveFailed), 'error');
    }
  }

  const blocked = f ? formProblems(f).includes('title') : true;
  // Back to the booking, also when this screen was opened straight from a link.
  const done = () =>
    router.dismissTo({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId },
    });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={done} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {msgs.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {m.detail.editTitle}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loading && !data ? (
          <>
            <Skeleton style={{ height: 96, borderRadius: radius.card }} />
            <Skeleton style={{ height: 72 }} />
            <Skeleton style={{ height: 72 }} />
            <Skeleton style={{ height: 160, borderRadius: radius.card }} />
          </>
        ) : error && !data ? (
          <ErrorBlock message={m.detail.loadFailed} onRetry={() => void refetch()} />
        ) : !f ? (
          <EmptyBlock message={m.app.notFound} />
        ) : (
          <BookingForm value={f} onChange={setForm} />
        )}
      </ScrollView>
      {f && (
        <View style={styles.footer}>
          <Button
            label={saving ? msgs.common.saving : m.detail.saveChanges}
            busy={saving}
            disabled={blocked}
            onPress={() => void submit()}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m },
  footer: {
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
