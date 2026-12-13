import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { CodePlate } from '../../../../../src/components/CodePlate';
import {
  AlertIcon,
  ChevronLeftIcon,
  ExternalIcon,
  CameraIcon,
  ImageIcon,
  PinIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
} from '../../../../../src/components/Icons';
import { Segmented } from '../../../../../src/components/Segmented';
import { MoveBookingSheet } from '../../../../../src/components/MoveBookingSheet';
import { ConfirmSheet, Sheet } from '../../../../../src/components/Sheet';
import { useToast } from '../../../../../src/components/Toast';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { graphql } from '../../../../../src/gql';
import type { BookingDetailViewQuery } from '../../../../../src/gql/graphql';
import {
  AttachDocument,
  RemoveAttachmentDocument,
  RemoveBookingDocument,
} from '../../../../../src/lib/bookingMutations';
import { canMoveBooking } from '../../../../../src/lib/moveTargets';
import { messageFromError } from '../../../../../src/lib/errors';
import { uploadBookingFile, type PickedFile } from '../../../../../src/lib/importer';
import { pickDocuments, pickPhotos, takePhoto } from '../../../../../src/lib/pick';
import { formatRelative } from '../../../../../src/lib/format';
import {
  BOOKING_TYPES,
  SOURCE_LABEL,
  bookingPrice,
  dayShift,
  directions,
  duration,
  fileExt,
  fileSize,
  localDayLong,
  localDayTime,
  localTime,
  reminderWhen,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useNow } from '../../../../../src/lib/useNow';
import { colors, font, radius, space, text, TOUCH } from '../../../../../src/theme/tokens';

const BookingDetailViewDocument = graphql(`
  query BookingDetailView($id: ID!, $bookingId: ID!) {
    trip(id: $id) {
      id
      booking(id: $bookingId) {
        id
        type
        status
        source
        title
        provider
        confirmationCode
        bookingUrl
        startLocal
        endLocal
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
        missingFields
        createdAt
        createdBy {
          id
          name
        }
        segments {
          id
          number
          fromCode
          fromName
          toCode
          toName
          departsAt
          arrivesAt
          departLocal
          arriveLocal
          departTz
          arriveTz
        }
        attachments {
          id
          fileName
          mimeType
          sizeBytes
          url
        }
      }
      reminders(limit: 50) {
        key
        kind
        title
        body
        fireAt
        targetAt
        booking {
          id
        }
      }
    }
  }
`);

type Full = NonNullable<NonNullable<BookingDetailViewQuery['trip']>['booking']>;

/**
 * A booking on the phone (rules §2 · 09 and M1–M4 · App booking detail): what you need at a
 * counter first (the code), then how to get there, the schedule, details, documents and reminders.
 */
export default function BookingDetailScreen() {
  const { bookingId, leg } = useLocalSearchParams<{ bookingId: string; leg?: string }>();
  const { trip } = useTrip();
  const { data, loading, error, refetch } = useQuery(BookingDetailViewDocument, {
    variables: { id: trip.id, bookingId },
  });
  const [refreshing, setRefreshing] = useState(false);

  const back = (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } })
      }
      style={styles.back}
    >
      <ChevronLeftIcon size={16} color={colors.accentStrong} />
      <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
        All bookings
      </Text>
    </Pressable>
  );

  let body: ReactNode;
  if (loading && !data) {
    body = (
      <>
        <Skeleton style={{ height: 56, width: '80%' }} />
        <Skeleton style={{ height: TOUCH, width: 160 }} />
        <Skeleton style={{ height: 180, borderRadius: radius.card }} />
        <Skeleton style={{ height: 140, borderRadius: radius.card }} />
      </>
    );
  } else if (error && !data) {
    body = <ErrorBlock message="We couldn't load this booking." onRetry={() => void refetch()} />;
  } else if (!data?.trip?.booking) {
    body = (
      <EmptyBlock message="Booking not found. It may have been deleted by someone on the trip." />
    );
  } else {
    const b = data.trip.booking;
    body = (
      <Detail
        booking={b}
        reminders={data.trip.reminders.filter((r) => r.booking.id === b.id)}
        initialLeg={leg}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void refetch()
              .catch(() => undefined)
              .finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {back}
      {body}
    </ScrollView>
  );
}

function Detail({
  booking: b,
  reminders,
  initialLeg,
}: {
  /** The leg whose row was tapped in the list. */
  initialLeg?: string;
  booking: Full;
  reminders: NonNullable<BookingDetailViewQuery['trip']>['reminders'];
}) {
  const { trip, viewerId, canEdit } = useTrip();
  const nowMs = useNow();
  const [leg, setLeg] = useState(initialLeg ?? '0');
  const type = BOOKING_TYPES[b.type];
  const segments = b.segments;
  const seg = segments[Math.min(Number(leg), segments.length - 1)];
  const price = bookingPrice(b.price, b.currency);
  const isCar = b.type === 'CAR_RENTAL';
  const car = isCar ? b.carRental : null;
  const route = directions(b, seg);
  const manageLabel =
    b.type === 'FLIGHT'
      ? 'Manage on airline site'
      : b.type === 'STAY'
        ? 'Manage reservation'
        : 'Open on provider site';
  const legLabel = (i: number) =>
    segments.length === 2 ? (i === 0 ? 'Outbound' : 'Return') : `Leg ${i + 1}`;
  const status = b.missingFields.length
    ? 'Needs details'
    : b.status === 'CANCELLED'
      ? 'Cancelled'
      : 'Confirmed';
  const client = useApolloClient();
  const toast = useToast();
  const [attaching, setAttaching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [movingBooking, setMovingBooking] = useState(false);
  const [removingDoc, setRemovingDoc] = useState<Full['attachments'][number] | null>(null);
  const [attach] = useMutation(AttachDocument);
  const [removeBooking, { loading: deleting }] = useMutation(RemoveBookingDocument);
  const [removeAttachment, { loading: deletingDoc }] = useMutation(RemoveAttachmentDocument);
  const edit = () =>
    router.push({
      pathname: '/trips/[id]/bookings/edit/[bookingId]',
      params: { id: trip.id, bookingId: b.id },
    });

  async function addDocuments(get: () => Promise<PickedFile[]>) {
    setAttaching(false);
    let picked: PickedFile[];
    try {
      picked = await get();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't open that.", 'error');
      return;
    }
    if (!picked.length) return;
    setUploading(true);
    try {
      for (const file of picked) {
        const res = await uploadBookingFile(trip.id, file);
        await attach({ variables: { attachmentId: res.attachment.id, bookingId: b.id } });
      }
      await client.refetchQueries({ include: 'active' });
      toast(picked.length === 1 ? 'Document attached' : `${picked.length} documents attached`);
    } catch (err) {
      toast(err instanceof Error ? err.message : messageFromError(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function deleteBooking() {
    try {
      await removeBooking({ variables: { id: b.id } });
      client.cache.evict({ id: client.cache.identify({ __typename: 'Booking', id: b.id }) });
      client.cache.gc();
      await client.refetchQueries({ include: 'active' });
      toast('Booking deleted');
      setConfirmDelete(false);
      router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });
    } catch (err) {
      toast(messageFromError(err, "Couldn't delete the booking. Please try again."), 'error');
    }
  }

  async function deleteDocument(id: string) {
    try {
      await removeAttachment({ variables: { id } });
      await client.refetchQueries({ include: 'active' });
      setRemovingDoc(null);
      toast('File deleted');
    } catch (err) {
      toast(messageFromError(err, "Couldn't delete the file. Please try again."), 'error');
    }
  }

  return (
    <>
      <View style={styles.titleRow}>
        <View style={styles.bigChip}>
          <Text variant="label" color={colors.accentStrong} style={{ fontFamily: font.extrabold }}>
            {type.code}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            {b.title}
          </Text>
          <Text variant="ui" color={colors.inkMuted}>
            {[type.label, b.provider].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      {/* What people need at a counter comes first. */}
      {b.confirmationCode && (
        <View style={[styles.card, { gap: space.xs }]}>
          <Text variant="meta" color={colors.inkMuted}>
            Confirmation · press and hold to copy
          </Text>
          <CodePlate code={b.confirmationCode} large />
        </View>
      )}

      {(route || b.bookingUrl || canEdit) && (
        <View style={{ gap: space.s }}>
          {b.bookingUrl && (
            <ActionButton
              primary
              label={manageLabel}
              icon={<ExternalIcon size={16} color={colors.surface} />}
              onPress={() => void Linking.openURL(b.bookingUrl!)}
            />
          )}
          {route && (
            <ActionButton
              label={route.label}
              icon={<PinIcon size={16} color={colors.ink} />}
              onPress={() => void Linking.openURL(route.url)}
            />
          )}
          {canEdit && <Button variant="secondary" label="Edit booking" onPress={edit} />}
        </View>
      )}

      {b.missingFields.length > 0 && (
        <View style={styles.alert} accessibilityRole="summary">
          <AlertIcon size={20} color={colors.attentionInk} />
          <View style={{ flex: 1, gap: space.s }}>
            <Text variant="ui">
              Missing {b.missingFields.join(' and ')}, so it can't show on the itinerary yet.
            </Text>
            {canEdit && (
              <Button
                variant="secondary"
                label="Add details"
                onPress={edit}
                style={{ alignSelf: 'flex-start' }}
              />
            )}
          </View>
        </View>
      )}

      {segments.length > 1 && (
        <Segmented
          label="Legs"
          value={leg}
          onChange={setLeg}
          options={segments.map((s, i) => ({ value: String(i), label: legLabel(i) }))}
        />
      )}

      {seg ? (
        <View
          style={[styles.card, { gap: space.m }]}
          accessibilityLabel={segments.length > 1 ? legLabel(Number(leg)) : 'Schedule'}
        >
          <Text variant="label" color={colors.accentStrong}>
            {[localDayLong(seg.departLocal), seg.number].filter(Boolean).join(' · ').toUpperCase()}
          </Text>
          <View style={styles.legRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="timetable" style={styles.legTime}>
                {localTime(seg.departLocal) ?? '—'}
              </Text>
              <Text variant="ui" numberOfLines={1} style={styles.semibold}>
                {seg.fromCode ?? seg.fromName ?? 'From'}
              </Text>
              {seg.fromCode && seg.fromName && (
                <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                  {seg.fromName}
                </Text>
              )}
            </View>
            <View style={styles.legMid}>
              <View style={styles.legLine} />
              {seg.arrivesAt && (
                <Text variant="meta" color={colors.inkMuted} style={styles.semibold}>
                  {duration(seg.departsAt, seg.arrivesAt)}
                </Text>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
              <Text variant="timetable" style={styles.legTime}>
                {localTime(seg.arriveLocal) ?? '—'}
                <Text variant="ui">{dayShift(seg.departLocal, seg.arriveLocal)}</Text>
              </Text>
              <Text variant="ui" numberOfLines={1} style={styles.semibold}>
                {seg.toCode ?? seg.toName ?? 'To'}
              </Text>
              {seg.toCode && seg.toName && (
                <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                  {seg.toName}
                </Text>
              )}
            </View>
          </View>
          {seg.departTz && seg.arriveTz && seg.departTz !== seg.arriveTz && (
            <Text variant="meta" color={colors.inkMuted}>
              Times are local: departure in {seg.departTz}, arrival in {seg.arriveTz}.
            </Text>
          )}
        </View>
      ) : (
        <View style={[styles.card, styles.facts]}>
          <Fact
            label={b.type === 'STAY' ? 'Check-in' : isCar ? 'Pick-up' : 'Starts'}
            value={localDayTime(b.startLocal) ?? 'Not set'}
          />
          {(b.endLocal || b.type === 'STAY' || isCar) && (
            <Fact
              label={b.type === 'STAY' ? 'Check-out' : isCar ? 'Return' : 'Ends'}
              value={localDayTime(b.endLocal) ?? 'Not set'}
            />
          )}
          {b.location && <Fact label={isCar ? 'Pick-up place' : 'Where'} value={b.location} />}
          {car?.dropOffLocation && <Fact label="Return place" value={car.dropOffLocation} />}
        </View>
      )}

      {car && <CarCard car={car} />}

      {(b.address || b.notes) && (
        <View style={[styles.card, { gap: space.s }]}>
          {b.address && (
            <View>
              <Text variant="ui" style={styles.semibold}>
                {isCar ? 'Pick-up address' : 'Address'}
              </Text>
              <Text variant="ui" selectable>
                {b.address}
              </Text>
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  void Linking.openURL(
                    directions({ type: b.type, location: b.location, address: b.address })!.url,
                  )
                }
                style={styles.inlineLink}
              >
                <PinIcon size={14} color={colors.accentStrong} />
                <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
                  Get directions
                </Text>
              </Pressable>
            </View>
          )}
          {b.notes && (
            <Text variant="ui" color={colors.inkSecondary} selectable>
              {b.notes}
            </Text>
          )}
        </View>
      )}

      <View style={styles.card}>
        {b.travellers ? (
          <DlRow k={b.type === 'FLIGHT' ? 'Passengers' : 'People'} v={String(b.travellers)} />
        ) : null}
        {price && <DlRow k="Price" v={price} />}
        <DlRow k="Status" v={status} />
        <DlRow
          k="Added"
          v={`${b.createdBy.id === viewerId ? 'You' : b.createdBy.name} · ${formatRelative(b.createdAt, nowMs)}`}
        />
        <DlRow k="Source" v={SOURCE_LABEL[b.source]} />
      </View>

      <View style={[styles.card, { gap: space.xs }]}>
        <Text variant="title" accessibilityRole="header">
          Documents
        </Text>
        {b.attachments.length === 0 ? (
          <Text variant="ui" color={colors.inkMuted}>
            No files yet.
          </Text>
        ) : (
          b.attachments.map((a) => (
            <View key={a.id} style={styles.docRow}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Open ${a.fileName}, ${fileSize(a.sizeBytes)}`}
                onPress={() => void Linking.openURL(a.url)}
                style={styles.doc}
              >
                <View style={styles.docChip}>
                  <Text variant="label" color={colors.attentionInk}>
                    {fileExt(a.fileName, a.mimeType)}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="ui" numberOfLines={1} style={styles.semibold}>
                    {a.fileName}
                  </Text>
                  <Text variant="meta" color={colors.inkMuted}>
                    {fileSize(a.sizeBytes)} · open
                  </Text>
                </View>
              </Pressable>
              {canEdit && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${a.fileName}`}
                  onPress={() => setRemovingDoc(a)}
                  style={styles.iconBtn}
                >
                  <TrashIcon size={16} color={colors.inkMuted} />
                </Pressable>
              )}
            </View>
          ))
        )}
        {canEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: uploading }}
            disabled={uploading}
            onPress={() => setAttaching(true)}
            style={[styles.attach, uploading && { opacity: 0.6 }]}
          >
            <PlusIcon size={16} color={colors.inkSecondary} />
            <Text variant="ui" color={colors.inkSecondary} style={styles.semibold}>
              {uploading
                ? 'Uploading…'
                : b.type === 'FLIGHT'
                  ? 'Attach boarding passes'
                  : 'Attach a document'}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.card, { gap: space.xs }]}>
        <Text variant="title" accessibilityRole="header">
          Reminders
        </Text>
        {reminders.length === 0 ? (
          <Text variant="ui" color={colors.inkMuted}>
            No upcoming reminders for this booking.
          </Text>
        ) : (
          reminders.map((r, i) => (
            <View key={r.key} style={[styles.reminder, i > 0 && styles.rule]}>
              <Text variant="ui" style={styles.semibold}>
                {r.title}
              </Text>
              <Text variant="meta" color={colors.inkMuted}>
                {reminderWhen(r, trip.timeZone, nowMs)} · {r.body}
              </Text>
            </View>
          ))
        )}
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.push({ pathname: '/trips/[id]/bookings/calendar', params: { id: trip.id } })
          }
          style={styles.reminderLink}
        >
          <Text variant="ui" color={colors.accentStrong} style={styles.semibold}>
            Reminder settings
          </Text>
        </Pressable>
      </View>

      {canMoveBooking(canEdit) && (
        <Button
          variant="secondary"
          label="Move to another trip"
          onPress={() => setMovingBooking(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      {canEdit && (
        <Button
          variant="destructive"
          label="Delete booking"
          onPress={() => setConfirmDelete(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      {attaching && (
        <Sheet title="Attach a document" onClose={() => setAttaching(false)}>
          <AttachOption
            icon={<UploadIcon size={20} color={colors.accent} />}
            label="Choose a file"
            onPress={() => void addDocuments(pickDocuments)}
          />
          <AttachOption
            icon={<CameraIcon size={20} color={colors.accent} />}
            label="Take a photo"
            onPress={() => void addDocuments(takePhoto)}
          />
          <AttachOption
            icon={<ImageIcon size={20} color={colors.accent} />}
            label="Choose photos"
            onPress={() => void addDocuments(pickPhotos)}
          />
        </Sheet>
      )}
      {movingBooking && (
        <MoveBookingSheet
          tripId={trip.id}
          bookingId={b.id}
          title={b.title}
          onClose={() => setMovingBooking(false)}
          onMoved={async (toTripId) => {
            router.replace({
              pathname: '/trips/[id]/bookings/[bookingId]',
              params: { id: toTripId, bookingId: b.id },
            });
            await client.refetchQueries({ include: 'active' });
          }}
        />
      )}
      {confirmDelete && (
        <ConfirmSheet
          title={`Delete ${b.title}?`}
          body="The booking and its documents are removed for everyone on the trip."
          confirmLabel="Delete booking"
          busy={deleting}
          onConfirm={() => void deleteBooking()}
          onClose={() => setConfirmDelete(false)}
        />
      )}
      {removingDoc && (
        <ConfirmSheet
          title={`Delete ${removingDoc.fileName}?`}
          body="The file is removed from this booking for everyone on the trip."
          confirmLabel="Delete file"
          busy={deletingDoc}
          onConfirm={() => void deleteDocument(removingDoc.id)}
          onClose={() => setRemovingDoc(null)}
        />
      )}
    </>
  );
}

function AttachOption({
  icon,
  label,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.attachRow,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.attachIcon}>{icon}</View>
      <Text variant="strong">{label}</Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  icon,
  onPress,
  primary = false,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary ? styles.actionPrimary : styles.actionSecondary,
        pressed && { backgroundColor: primary ? colors.signRaised : colors.surfaceMuted },
      ]}
    >
      {icon}
      <Text variant="strong" color={primary ? colors.surface : colors.ink}>
        {label}
      </Text>
    </Pressable>
  );
}

type CarDetails = NonNullable<Full['carRental']>;

/** The rental car (rules M1–M4 · App booking detail): what it is, who drives, where the desk is. */
function CarCard({ car }: { car: CarDetails }) {
  const rows: [string, string][] = [];
  if (car.car) rows.push(['Car', car.car]);
  if (car.gearbox) rows.push(['Gearbox', car.gearbox === 'MANUAL' ? 'Manual' : 'Automatic']);
  if (car.drivers.length)
    rows.push([
      car.drivers.length > 1 ? 'Drivers' : 'Driver',
      car.drivers.map((d) => d.name).join(', '),
    ]);
  if (car.fuelPolicy) rows.push(['Fuel', car.fuelPolicy]);
  if (car.insurance) rows.push(['Insurance', car.insurance]);
  if (car.dropOffAddress) rows.push(['Return address', car.dropOffAddress]);
  return (
    <View style={[styles.card, { gap: space.xs }]}>
      <Text variant="title" accessibilityRole="header">
        Car
      </Text>
      {rows.map(([k, v]) => (
        <DlRow key={k} k={k} v={v} />
      ))}
      {car.pickUpInstructions && (
        <View style={styles.carNote}>
          <Text variant="ui" style={styles.semibold}>
            Pick-up instructions
          </Text>
          <Text variant="ui" color={colors.inkSecondary} selectable>
            {car.pickUpInstructions}
          </Text>
        </View>
      )}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="meta" color={colors.inkMuted}>
        {label}
      </Text>
      <Text variant="ui" style={styles.bold}>
        {value}
      </Text>
    </View>
  );
}

function DlRow({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.dl}>
      <Text variant="ui" color={colors.inkMuted}>
        {k}
      </Text>
      <Text variant="ui" style={[styles.semibold, { flexShrink: 1, textAlign: 'right' }]}>
        {v}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.s, paddingBottom: space.xl, gap: space.m },
  bold: { fontFamily: font.bold },
  carNote: {
    gap: space.xs,
    paddingTop: space.s,
    marginTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  semibold: { fontFamily: font.semibold },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  bigChip: {
    width: 48,
    height: 48,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m,
  },
  action: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    borderRadius: radius.control,
  },
  actionPrimary: { backgroundColor: colors.sign },
  actionSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
  },
  alert: {
    flexDirection: 'row',
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.attention,
    backgroundColor: colors.tintOrange,
  },
  legRow: { flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  legTime: { fontFamily: font.bold, fontSize: text.numeral },
  legMid: { alignItems: 'center', gap: space.xs },
  legLine: { width: 56, height: 1, backgroundColor: colors.borderInput },
  facts: { gap: space.s },
  fact: {
    backgroundColor: colors.bg,
    borderRadius: radius.control,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s + 2,
  },
  inlineLink: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dl: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.m,
    paddingVertical: space.xs + 2,
  },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  doc: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  attach: {
    minHeight: 48,
    marginTop: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
  attachRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.xs,
    borderRadius: radius.control,
  },
  attachIcon: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  docChip: {
    width: 36,
    height: TOUCH,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.attention,
  },
  reminder: { paddingVertical: space.s + 2, gap: 2 },
  reminderLink: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  rule: { borderTopWidth: 1, borderTopColor: colors.surfaceMuted },
});
