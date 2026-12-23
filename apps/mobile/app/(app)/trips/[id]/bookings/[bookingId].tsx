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
  missingList,
  reminderWhen,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useMessages } from '../../../../../src/lib/language';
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
  const m = useMessages().bookings;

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
        {m.detail.allBookings}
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
    body = <ErrorBlock message={m.detail.loadFailed} onRetry={() => void refetch()} />;
  } else if (!data?.trip?.booking) {
    body = <EmptyBlock message={m.app.notFound} />;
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
  const msgs = useMessages();
  const m = msgs.bookings;
  const t = m.detail;
  const [leg, setLeg] = useState(initialLeg ?? '0');
  const type = BOOKING_TYPES[b.type];
  const segments = b.segments;
  const seg = segments[Math.min(Number(leg), segments.length - 1)];
  const price = bookingPrice(b.price, b.currency);
  const isCar = b.type === 'CAR_RENTAL';
  const car = isCar ? b.carRental : null;
  const route = directions(b, seg);
  const manageLabel =
    b.type === 'FLIGHT' ? t.manageAirline : b.type === 'STAY' ? t.manageReservation : t.openOnSite;
  const legLabel = (i: number) =>
    segments.length === 2 ? (i === 0 ? t.outbound : t.return) : t.leg(i + 1);
  const status = b.missingFields.length
    ? t.needsDetails
    : b.status === 'CANCELLED'
      ? t.cancelled
      : t.confirmed;
  const client = useApolloClient();
  const toast = useToast();
  const [attaching, setAttaching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [movingBooking, setMovingBooking] = useState(false);
  const [removingDoc, setRemovingDoc] = useState<Full['attachments'][number] | null>(null);
  // Why deleting the booking, or a document, failed: said in its sheet, which stays open.
  const [deleteFailed, setDeleteFailed] = useState<string | null>(null);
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
      toast(err instanceof Error ? err.message : m.app.openFailed, 'error');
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
      toast(t.attached(picked.length));
    } catch (err) {
      toast(err instanceof Error ? err.message : messageFromError(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function deleteBooking() {
    setDeleteFailed(null);
    try {
      await removeBooking({ variables: { id: b.id } });
      client.cache.evict({ id: client.cache.identify({ __typename: 'Booking', id: b.id }) });
      client.cache.gc();
      await client.refetchQueries({ include: 'active' });
      toast(t.deleted);
      setConfirmDelete(false);
      router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });
    } catch (err) {
      setDeleteFailed(messageFromError(err, m.app.deleteFailed));
    }
  }

  async function deleteDocument(id: string) {
    setDeleteFailed(null);
    try {
      await removeAttachment({ variables: { id } });
      await client.refetchQueries({ include: 'active' });
      setRemovingDoc(null);
      toast(t.fileDeleted);
    } catch (err) {
      setDeleteFailed(messageFromError(err, m.app.deleteFileFailed));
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
            {m.app.confirmationHold}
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
          {canEdit && <Button variant="secondary" label={t.editTitle} onPress={edit} />}
        </View>
      )}

      {b.missingFields.length > 0 && (
        <View style={styles.alert} accessibilityRole="summary">
          <AlertIcon size={20} color={colors.attentionInk} />
          <View style={{ flex: 1, gap: space.s }}>
            <Text variant="ui">{t.missingBody(missingList(b.missingFields))}</Text>
            {canEdit && (
              <Button
                variant="secondary"
                label={m.addDetails}
                onPress={edit}
                style={{ alignSelf: 'flex-start' }}
              />
            )}
          </View>
        </View>
      )}

      {segments.length > 1 && (
        <Segmented
          label={t.legs}
          value={leg}
          onChange={setLeg}
          options={segments.map((s, i) => ({ value: String(i), label: legLabel(i) }))}
        />
      )}

      {seg ? (
        <View
          style={[styles.card, { gap: space.m }]}
          accessibilityLabel={segments.length > 1 ? legLabel(Number(leg)) : t.schedule}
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
                {seg.fromCode ?? seg.fromName ?? t.from}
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
                {seg.toCode ?? seg.toName ?? t.to}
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
              {t.timesLocal(seg.departTz, seg.arriveTz)}
            </Text>
          )}
        </View>
      ) : (
        <View style={[styles.card, styles.facts]}>
          <Fact
            label={b.type === 'STAY' ? t.checkIn : isCar ? t.pickUp : t.starts}
            value={localDayTime(b.startLocal) ?? t.notSet}
          />
          {(b.endLocal || b.type === 'STAY' || isCar) && (
            <Fact
              label={b.type === 'STAY' ? t.checkOut : isCar ? t.returns : t.ends}
              value={localDayTime(b.endLocal) ?? t.notSet}
            />
          )}
          {b.location && <Fact label={isCar ? t.pickUpPlace : t.where} value={b.location} />}
          {car?.dropOffLocation && <Fact label={t.returnPlace} value={car.dropOffLocation} />}
        </View>
      )}

      {car && <CarCard car={car} />}

      {(b.address || b.notes) && (
        <View style={[styles.card, { gap: space.s }]}>
          {b.address && (
            <View>
              <Text variant="ui" style={styles.semibold}>
                {isCar ? t.pickUpAddress : t.address}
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
                  {t.getDirections}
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
          <DlRow k={b.type === 'FLIGHT' ? t.passengers : t.people} v={String(b.travellers)} />
        ) : null}
        {price && <DlRow k={t.price} v={price} />}
        <DlRow k={t.status} v={status} />
        <DlRow
          k={t.added}
          v={`${b.createdBy.id === viewerId ? t.you : b.createdBy.name} · ${formatRelative(b.createdAt, nowMs)}`}
        />
        <DlRow k={t.source} v={SOURCE_LABEL[b.source]} />
      </View>

      <View style={[styles.card, { gap: space.xs }]}>
        <Text variant="title" accessibilityRole="header">
          {t.documents}
        </Text>
        {b.attachments.length === 0 ? (
          <Text variant="ui" color={colors.inkMuted}>
            {t.noFiles}
          </Text>
        ) : (
          b.attachments.map((a) => (
            <View key={a.id} style={styles.docRow}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={m.app.openFile(a.fileName, fileSize(a.sizeBytes))}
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
                    {fileSize(a.sizeBytes)} · {m.app.open}
                  </Text>
                </View>
              </Pressable>
              {canEdit && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.deleteFile(a.fileName)}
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
              {uploading ? t.uploading : b.type === 'FLIGHT' ? t.attachPasses : t.attachDocument}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.card, { gap: space.xs }]}>
        <Text variant="title" accessibilityRole="header">
          {t.reminders}
        </Text>
        {reminders.length === 0 ? (
          <Text variant="ui" color={colors.inkMuted}>
            {t.noReminders}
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
            {t.reminderSettings}
          </Text>
        </Pressable>
      </View>

      {canMoveBooking(canEdit) && (
        <Button
          variant="secondary"
          label={t.move}
          onPress={() => setMovingBooking(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      {canEdit && (
        <Button
          variant="destructive"
          label={t.delete}
          onPress={() => setConfirmDelete(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      {attaching && (
        <Sheet title={t.attachDocument} onClose={() => setAttaching(false)} flush>
          <AttachOption
            icon={<UploadIcon size={20} color={colors.accent} />}
            label={m.app.chooseFile}
            onPress={() => void addDocuments(pickDocuments)}
          />
          <AttachOption
            icon={<CameraIcon size={20} color={colors.accent} />}
            label={m.app.takePhoto}
            onPress={() => void addDocuments(takePhoto)}
          />
          <AttachOption
            icon={<ImageIcon size={20} color={colors.accent} />}
            label={m.app.choosePhotos}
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
          title={t.deleteTitle(b.title)}
          body={t.deleteBody}
          confirmLabel={t.delete}
          busy={deleting}
          error={deleteFailed}
          onConfirm={() => void deleteBooking()}
          onClose={() => {
            setConfirmDelete(false);
            setDeleteFailed(null);
          }}
        />
      )}
      {removingDoc && (
        <ConfirmSheet
          title={t.deleteFileTitle(removingDoc.fileName)}
          body={t.deleteFileBody}
          confirmLabel={t.deleteFileConfirm}
          busy={deletingDoc}
          error={deleteFailed}
          onConfirm={() => void deleteDocument(removingDoc.id)}
          onClose={() => {
            setRemovingDoc(null);
            setDeleteFailed(null);
          }}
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
  const t = useMessages().bookings.detail;
  const rows: [string, string][] = [];
  if (car.car) rows.push([t.car, car.car]);
  if (car.gearbox) rows.push([t.gearbox, car.gearbox === 'MANUAL' ? t.manual : t.automatic]);
  if (car.drivers.length)
    rows.push([t.drivers(car.drivers.length), car.drivers.map((d) => d.name).join(', ')]);
  if (car.fuelPolicy) rows.push([t.fuel, car.fuelPolicy]);
  if (car.insurance) rows.push([t.insurance, car.insurance]);
  if (car.dropOffAddress) rows.push([t.returnAddress, car.dropOffAddress]);
  return (
    <View style={[styles.card, { gap: space.xs }]}>
      <Text variant="title" accessibilityRole="header">
        {t.car}
      </Text>
      {rows.map(([k, v]) => (
        <DlRow key={k} k={k} v={v} />
      ))}
      {car.pickUpInstructions && (
        <View style={styles.carNote}>
          <Text variant="ui" style={styles.semibold}>
            {t.pickUpInstructions}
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
    paddingHorizontal: space.m,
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
