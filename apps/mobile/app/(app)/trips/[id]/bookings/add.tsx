import { useApolloClient, useMutation } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { BookingForm } from '../../../../../src/components/BookingForm';
import { Button } from '../../../../../src/components/Button';
import { CameraIcon, CloseIcon, ImageIcon, UploadIcon } from '../../../../../src/components/Icons';
import { Text } from '../../../../../src/components/Text';
import { TextField } from '../../../../../src/components/TextField';
import { useToast } from '../../../../../src/components/Toast';
import type { BookingSource } from '../../../../../src/gql/graphql';
import {
  AddBookingDocument,
  ReadBookingTextDocument,
  RemoveAttachmentDocument,
} from '../../../../../src/lib/bookingMutations';
import { foundLabel } from '../../../../../src/lib/drafts';
import { messageFromError } from '../../../../../src/lib/errors';
import { uploadBookingFile, type PickedFile } from '../../../../../src/lib/importer';
import { pickDocuments, pickPhotos, takePhoto } from '../../../../../src/lib/pick';
import { takeSharedImport } from '../../../../../src/lib/sharedImport';
import {
  BOOKING_TYPES,
  SOURCE_LABEL,
  fileExt,
  formProblems,
  formStateFrom,
  toBookingInput,
  type BookingDraft,
  type BookingFormState,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

interface FileItem {
  key: string;
  name: string;
  ext: string;
  status: 'reading' | 'done' | 'error';
  message: string;
  attachmentId?: string;
}

interface ReviewItem {
  key: string;
  form: BookingFormState;
  source: BookingSource;
  sourceName: string | null;
  attachmentId: string | null;
}

let seq = 0;
const nextKey = () => `k${++seq}`;

/**
 * Add booking on the phone (rules §2 · 08 Add booking, M1–M4 · App add booking): a full-screen
 * flow. Collect (a file, a photo, the camera, pasted text, or by hand), then review what was read
 * and save. Leaving without saving removes the files uploaded on the way.
 */
export default function AddBookingScreen() {
  const { trip } = useTrip();
  const people = trip.members.map((m) => m.user);
  const client = useApolloClient();
  const toast = useToast();
  const [step, setStep] = useState<'collect' | 'review'>('collect');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTextState, setPasteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [read, { loading: reading }] = useMutation(ReadBookingTextDocument);
  const [create] = useMutation(AddBookingDocument);
  const [removeAttachment] = useMutation(RemoveAttachmentDocument);

  // Files uploaded here that no saved booking uses yet: removed when the screen goes away.
  const unsaved = useRef(new Set<string>());
  useEffect(() => {
    const pending = unsaved.current;
    return () => {
      for (const id of pending) void removeAttachment({ variables: { id } }).catch(() => undefined);
    };
  }, [removeAttachment]);

  const toItems = (
    drafts: BookingDraft[],
    source: BookingSource,
    sourceName: string | null,
    attachmentId: string | null,
  ) =>
    drafts.map<ReviewItem>((d, i) => ({
      key: nextKey(),
      form: formStateFrom(d, trip.currency, people),
      source,
      sourceName,
      // One file can hold several bookings; the document is attached to the first.
      attachmentId: i === 0 ? attachmentId : null,
    }));

  async function addFiles(get: () => Promise<PickedFile[]>) {
    let picked: PickedFile[];
    try {
      picked = await get();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't open that.", 'error');
      return;
    }
    if (!picked.length) return;
    const entries = picked.map<FileItem>((f) => ({
      key: nextKey(),
      name: f.name,
      ext: fileExt(f.name, f.mimeType),
      status: 'reading',
      message: 'Reading…',
    }));
    setFiles((prev) => [...prev, ...entries]);
    await Promise.all(
      picked.map(async (file, i) => {
        const key = entries[i]!.key;
        try {
          const res = await uploadBookingFile(trip.id, file);
          unsaved.current.add(res.attachment.id);
          const drafts = res.drafts.length
            ? res.drafts
            : [
                {
                  type: 'OTHER',
                  title: file.name.replace(/\.[^.]+$/, ''),
                  segments: [],
                  fromSource: [],
                  toCheck: [],
                  source: res.kind,
                } as BookingDraft,
              ];
          setItems((prev) => [...prev, ...toItems(drafts, res.kind, file.name, res.attachment.id)]);
          setFiles((prev) =>
            prev.map((f) =>
              f.key === key
                ? {
                    ...f,
                    status: 'done',
                    message: foundLabel(res.drafts, res.kind),
                    attachmentId: res.attachment.id,
                  }
                : f,
            ),
          );
        } catch (err) {
          setFiles((prev) =>
            prev.map((f) =>
              f.key === key
                ? {
                    ...f,
                    status: 'error',
                    message: err instanceof Error ? err.message : 'Upload failed.',
                  }
                : f,
            ),
          );
        }
      }),
    );
  }

  async function readPasted(pasteText = pasteTextState) {
    try {
      const { data } = await read({ variables: { tripId: trip.id, text: pasteText } });
      const drafts = (data?.parseBookingText ?? []).map(
        (d) => ({ ...d, segments: d.segments ?? [] }) as BookingDraft,
      );
      if (drafts.length === 0) {
        toast("We couldn't find a booking in that text. You can enter it by hand.", 'error');
        return;
      }
      setItems((prev) => [...prev, ...toItems(drafts, 'TEXT', 'Pasted email', null)]);
      setFiles((prev) => [
        ...prev,
        {
          key: nextKey(),
          name: 'Pasted email text',
          ext: 'TEXT',
          status: 'done',
          message: foundLabel(drafts, 'TEXT'),
        },
      ]);
      setPasteText('');
      setPasteOpen(false);
    } catch (err) {
      toast(messageFromError(err), 'error');
    }
  }

  function removeFile(f: FileItem) {
    setFiles((prev) => prev.filter((x) => x.key !== f.key));
    setItems((prev) =>
      prev.filter((it) =>
        f.attachmentId ? it.attachmentId !== f.attachmentId && it.sourceName !== f.name : true,
      ),
    );
    if (f.attachmentId) {
      unsaved.current.delete(f.attachmentId);
      void removeAttachment({ variables: { id: f.attachmentId } }).catch(() => undefined);
    }
  }

  function enterByHand() {
    setItems((prev) => [
      ...prev,
      {
        key: nextKey(),
        form: formStateFrom({ type: 'FLIGHT', title: '' }, trip.currency),
        source: 'MANUAL',
        sourceName: null,
        attachmentId: null,
      },
    ]);
    setCurrent(items.length);
    setStep('review');
  }

  async function saveAll() {
    setSaving(true);
    const ids: string[] = [];
    try {
      for (const it of items) {
        const { data } = await create({
          variables: {
            tripId: trip.id,
            input: toBookingInput(it.form),
            source: it.source,
            attachmentIds: it.attachmentId ? [it.attachmentId] : [],
          },
        });
        if (data?.createBooking.id) ids.push(data.createBooking.id);
        if (it.attachmentId) unsaved.current.delete(it.attachmentId);
      }
      // A file whose bookings were all removed in review isn't kept.
      await client.refetchQueries({ include: 'active' });
      toast(ids.length === 1 ? 'Booking added' : `${ids.length} bookings added`);
      if (ids.length === 1)
        router.replace({
          pathname: '/trips/[id]/bookings/[bookingId]',
          params: { id: trip.id, bookingId: ids[0]! },
        });
      else toList();
    } catch (err) {
      // Keep what wasn't saved so nothing is lost.
      setItems((prev) => prev.slice(ids.length));
      setCurrent(0);
      toast(messageFromError(err, "Some bookings couldn't be saved. Please try again."), 'error');
      if (ids.length) await client.refetchQueries({ include: 'active' });
    } finally {
      setSaving(false);
    }
  }

  const toList = () =>
    router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });
  // Shared to Nislope from another app: read it straight away (once, when the screen opens).
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !shared) return;
    started.current = true;
    const item = takeSharedImport();
    if (!item) return;
    if (item.files.length) void addFiles(() => Promise.resolve(item.files));
    if (item.text) {
      setPasteOpen(true);
      setPasteText(item.text);
      if (item.text.trim().length >= 20) void readPasted(item.text);
    }
    // addFiles and readPasted are this render's; the shared item is read exactly once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);

  const busy = files.some((f) => f.status === 'reading');
  const problems = items.map((it) => formProblems(it.form));
  const blocked = problems.filter((p) => p.includes('title')).length;
  const incomplete = problems.filter((p) => p.length > 0).length;
  const cur = items[Math.min(current, items.length - 1)];
  const n = items.length;

  const head = (
    <View style={styles.head}>
      <Pressable
        accessibilityRole="button"
        onPress={() => (step === 'review' ? setStep('collect') : toList())}
        style={styles.headBtn}
      >
        <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
          {step === 'review' ? 'Back' : 'Cancel'}
        </Text>
      </Pressable>
      <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
        {step === 'collect' ? 'Add booking' : 'Review bookings'}
      </Text>
      <View style={styles.headBtn} />
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {head}
      {step === 'collect' ? (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text variant="ui" color={colors.inkSecondary}>
              Add a confirmation email, PDF or ticket photo and we'll read the details: flights,
              stays, shows and more. You check everything before it's saved.
            </Text>
            <View style={{ gap: space.s }}>
              <Option
                icon={<UploadIcon size={20} color={colors.accent} />}
                title="Choose a file"
                detail="PDF, email (.eml, .msg) or screenshot · up to 15 MB"
                onPress={() => void addFiles(pickDocuments)}
              />
              <Option
                icon={<CameraIcon size={20} color={colors.accent} />}
                title="Take a photo"
                detail="Of a ticket or a printed confirmation"
                onPress={() => void addFiles(takePhoto)}
              />
              <Option
                icon={<ImageIcon size={20} color={colors.accent} />}
                title="Choose photos"
                detail="Screenshots and photos from your gallery"
                onPress={() => void addFiles(pickPhotos)}
              />
            </View>

            <View style={styles.row}>
              <Button
                variant="secondary"
                label="Paste email text"
                accessibilityState={{ expanded: pasteOpen }}
                onPress={() => setPasteOpen((v) => !v)}
                style={{ flex: 1 }}
              />
              <Button
                variant="secondary"
                label="Enter by hand"
                onPress={enterByHand}
                style={{ flex: 1 }}
              />
            </View>

            {pasteOpen && (
              <View style={{ gap: space.s }}>
                <TextField
                  label="Confirmation email"
                  value={pasteTextState}
                  onChangeText={setPasteText}
                  placeholder="Paste the whole email, including the booking reference"
                  multiline
                  style={styles.paste}
                />
                <Button
                  variant="secondary"
                  label={reading ? 'Reading…' : 'Read text'}
                  busy={reading}
                  disabled={pasteTextState.trim().length < 20}
                  onPress={() => void readPasted()}
                  style={{ alignSelf: 'flex-start' }}
                />
              </View>
            )}

            {files.length > 0 && (
              <View accessibilityLabel="Files" style={{ gap: space.s }}>
                {files.map((f) => (
                  <View key={f.key} style={styles.file}>
                    <View style={styles.fileChip}>
                      <Text variant="label" color={colors.inkSecondary}>
                        {f.ext}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text variant="ui" numberOfLines={1} style={styles.semibold}>
                        {f.name}
                      </Text>
                      <Text
                        variant="meta"
                        accessibilityRole={f.status === 'error' ? 'alert' : undefined}
                        accessibilityLiveRegion="polite"
                        color={
                          f.status === 'error'
                            ? colors.negativeInk
                            : f.status === 'reading'
                              ? colors.inkMuted
                              : f.message.startsWith('Found')
                                ? colors.accentStrong
                                : colors.attentionInk
                        }
                        style={styles.semibold}
                      >
                        {f.message}
                      </Text>
                    </View>
                    {f.status !== 'reading' && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${f.name}`}
                        onPress={() => removeFile(f)}
                        style={styles.iconBtn}
                      >
                        <CloseIcon size={16} color={colors.inkMuted} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}

            <Text variant="meta" color={colors.inkMuted}>
              Files are private to this trip. Nislope reads the booking details airlines and hotels
              include in their emails and PDFs.
            </Text>
          </ScrollView>
          <Footer>
            <Button
              label={
                busy
                  ? 'Reading…'
                  : n === 0
                    ? 'Review bookings'
                    : `Review ${n} booking${n === 1 ? '' : 's'}`
              }
              busy={busy}
              disabled={n === 0}
              onPress={() => setStep('review')}
            />
          </Footer>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text variant="ui" color={colors.inkSecondary}>
              Check what we read before it's added to the trip.
            </Text>
            {n > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                accessibilityLabel="Found bookings"
                style={styles.chipTrack}
                contentContainerStyle={styles.chips}
              >
                {items.map((it, i) => {
                  const p = problems[i]!;
                  const on = it.key === cur?.key;
                  return (
                    <Pressable
                      key={it.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      onPress={() => setCurrent(i)}
                      style={[styles.found, on && styles.foundOn]}
                    >
                      <View style={styles.typeChip}>
                        <Text
                          variant="label"
                          color={colors.accentStrong}
                          style={{ fontFamily: font.extrabold }}
                        >
                          {BOOKING_TYPES[it.form.type].code}
                        </Text>
                      </View>
                      <View style={{ maxWidth: 150 }}>
                        <Text variant="ui" numberOfLines={1} style={styles.semibold}>
                          {it.form.title || 'Untitled booking'}
                        </Text>
                        <Text
                          variant="meta"
                          color={p.length ? colors.attentionInk : colors.accentStrong}
                          style={styles.semibold}
                        >
                          {p.length ? `Needs ${p.join(' and ')}` : 'Ready'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            {cur ? (
              <>
                <View style={styles.sourceBar}>
                  <Text variant="ui" color={colors.inkSecondary} style={{ flex: 1 }}>
                    {SOURCE_LABEL[cur.source]}
                    {cur.sourceName ? ` · ${cur.sourceName}` : ''}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${cur.form.title || 'this booking'}`}
                    onPress={() => {
                      setItems((prev) => prev.filter((x) => x.key !== cur.key));
                      setCurrent((c) => Math.max(0, Math.min(c, n - 2)));
                    }}
                    style={styles.headBtn}
                  >
                    <Text variant="ui" color={colors.negativeInk} style={styles.bold}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
                <BookingForm
                  value={cur.form}
                  onChange={(form) =>
                    setItems((prev) => prev.map((x) => (x.key === cur.key ? { ...x, form } : x)))
                  }
                  showProvenance={cur.source !== 'MANUAL'}
                />
              </>
            ) : (
              <Text variant="ui" color={colors.inkMuted}>
                Nothing left to review. Go back to add a file.
              </Text>
            )}
          </ScrollView>
          <Footer>
            <Text variant="meta" color={colors.inkMuted} accessibilityLiveRegion="polite">
              {blocked
                ? `${blocked} need${blocked === 1 ? 's' : ''} a title`
                : incomplete
                  ? `${n - incomplete} ready · ${incomplete} can be finished later`
                  : `${n} ready`}
            </Text>
            <Button
              label={saving ? 'Saving…' : `Save ${n} booking${n === 1 ? '' : 's'}`}
              busy={saving}
              disabled={n === 0 || blocked > 0}
              onPress={() => void saveAll()}
            />
          </Footer>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function Option({
  icon,
  title,
  detail,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <View style={styles.optionIcon}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="strong">{title}</Text>
        <Text variant="meta" color={colors.inkMuted}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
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
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m },
  row: { flexDirection: 'row', gap: space.s },
  option: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  paste: { height: 140, paddingTop: 12, textAlignVertical: 'top' },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fileChip: {
    width: 40,
    height: 42,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  chipTrack: { marginHorizontal: -space.m, flexGrow: 0 },
  chips: { gap: space.s, paddingHorizontal: space.m },
  found: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  foundOn: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  typeChip: {
    width: 48,
    height: 36,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  sourceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: space.m,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  footer: {
    gap: space.s,
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
