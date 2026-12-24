import type { BookingSource, BookingType } from '../gql/graphql';
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';
import { formatMoney } from './format';
import { PART_OF_DAY, partEnd, type PartOfDay, type PlanTime } from './partOfDay';

const bt = () => messagesFor().bookingText;

/**
 * Type label + chip — design rules §1.5. Every booked thing wears the same solid Plan-blue chip (a plan
 * nobody has booked is dashed); the 3–5 letter code names the type, so section hues stay with their section.
 */
export const BOOKING_TYPES: Record<
  BookingType,
  { label: string; code: string; chip: string; tint: string }
> = {
  FLIGHT: {
    get label() {
      return bt().types.FLIGHT;
    },
    code: 'FLT',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  STAY: {
    get label() {
      return bt().types.STAY;
    },
    code: 'STAY',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  EVENT: {
    get label() {
      return bt().types.EVENT;
    },
    code: 'SHOW',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  ATTRACTION: {
    get label() {
      return bt().types.ATTRACTION;
    },
    code: 'SIGHT',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  TOUR: {
    get label() {
      return bt().types.TOUR;
    },
    code: 'TOUR',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  TRANSPORT: {
    get label() {
      return bt().types.TRANSPORT;
    },
    code: 'RAIL',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  CAR_RENTAL: {
    get label() {
      return bt().types.CAR_RENTAL;
    },
    code: 'CAR',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  DINING: {
    get label() {
      return bt().types.DINING;
    },
    code: 'FOOD',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
  OTHER: {
    get label() {
      return bt().types.OTHER;
    },
    code: 'MISC',
    chip: 'bg-accent-tint text-accent-strong',
    tint: 'bg-accent-tint text-accent-strong',
  },
};

/** The chip on an agenda row for one end of a stay or a car rental (the title says which booking). */
export const BOOKING_END = {
  CHECK_IN: {
    code: 'IN',
    get label() {
      return bt().ends.CHECK_IN;
    },
  },
  CHECK_OUT: {
    code: 'OUT',
    get label() {
      return bt().ends.CHECK_OUT;
    },
  },
  PICK_UP: {
    code: 'CAR',
    get label() {
      return bt().ends.PICK_UP;
    },
  },
  DROP_OFF: {
    code: 'CAR',
    get label() {
      return bt().ends.DROP_OFF;
    },
  },
} as const;
export type BookingEnd = keyof typeof BOOKING_END;

export const BOOKING_TYPE_ORDER: BookingType[] = [
  'FLIGHT',
  'STAY',
  'EVENT',
  'ATTRACTION',
  'TOUR',
  'TRANSPORT',
  'CAR_RENTAL',
  'DINING',
  'OTHER',
];

/** Filter groups on the Bookings screen. */
export const FILTER_GROUPS = [
  {
    value: 'ALL',
    get label() {
      return bt().filters.ALL;
    },
    types: BOOKING_TYPE_ORDER,
  },
  {
    value: 'FLIGHT',
    get label() {
      return bt().filters.FLIGHT;
    },
    types: ['FLIGHT'],
  },
  {
    value: 'STAY',
    get label() {
      return bt().filters.STAY;
    },
    types: ['STAY'],
  },
  {
    value: 'THINGS',
    get label() {
      return bt().filters.THINGS;
    },
    types: ['EVENT', 'ATTRACTION', 'TOUR'],
  },
  {
    value: 'TRANSPORT',
    get label() {
      return bt().filters.TRANSPORT;
    },
    types: ['TRANSPORT', 'CAR_RENTAL'],
  },
  {
    value: 'DINING',
    get label() {
      return bt().filters.DINING;
    },
    types: ['DINING', 'OTHER'],
  },
] as const satisfies readonly { value: string; label: string; types: readonly BookingType[] }[];

export const SOURCE_LABEL: Record<BookingSource, string> = {
  get MANUAL() {
    return bt().sources.MANUAL;
  },
  get EMAIL() {
    return bt().sources.EMAIL;
  },
  get PDF() {
    return bt().sources.PDF;
  },
  get IMAGE() {
    return bt().sources.IMAGE;
  },
  get TEXT() {
    return bt().sources.TEXT;
  },
};

// --- wall-clock strings from the API: "YYYY-MM-DDTHH:mm" (already in the place's local time) ---

const DAY_OPTS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
};
const formatters = new Map<string, Intl.DateTimeFormat>();
/** Formatters for the current language, made once per language. */
const dayFormat = (long: boolean) => {
  const key = `${intlLocale()}:${long}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(), long ? { ...DAY_OPTS, year: 'numeric' } : DAY_OPTS);
    formatters.set(key, f);
  }
  return f;
};

const asUtc = (local: string) => new Date(`${local.slice(0, 10)}T00:00:00Z`);
export const localDay = (local: string | null | undefined) =>
  local ? dayFormat(false).format(asUtc(local)) : null;
export const localDayLong = (local: string | null | undefined) =>
  local ? dayFormat(true).format(asUtc(local)) : null;
/** "Leave by" for a flight: 2 h 30 min before departure, the same rule as the server's reminder. */
export function leaveBy(departLocal: string | null | undefined): string | null {
  const t = localTime(departLocal);
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  const mins = (((h! * 60 + m! - 150) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export const localTime = (local: string | null | undefined) =>
  local && local.length > 10 ? local.slice(11, 16) : null;
export const localDate = (local: string | null | undefined) => (local ? local.slice(0, 10) : '');

/** "Fri, May 14 · 06:10" */
export const localDayTime = (local: string | null | undefined) =>
  local ? [localDay(local), localTime(local)].filter(Boolean).join(' · ') : null;

/** "+1" when the arrival is a day after departure. */
export function dayShift(from: string | null | undefined, to: string | null | undefined) {
  if (!from || !to) return '';
  const diff = Math.round((asUtc(to).getTime() - asUtc(from).getTime()) / 86_400_000);
  return diff > 0 ? ` +${diff}` : '';
}

/** "5 h 55 min" between two instants. */
export function duration(fromIso: string, toIso: string) {
  const mins = Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000);
  if (!Number.isFinite(mins) || mins <= 0) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const t = bt();
  return [h && t.hours(h), m && t.minutes(m)].filter(Boolean).join(' ');
}

/** "in 45 min" / "in 3 h 20 min" for a positive number of minutes. */
function inSpan(mins: number) {
  const t = bt();
  if (mins < 60) return t.inTime(t.minutes(mins));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return t.inTime(m ? `${t.hours(h)} ${t.minutes(m)}` : t.hours(h));
}

/** "in 45 min", "in 3 h 20 min", "in 2 days"; "now" this minute, "passed" after. */
export function countdown(iso: string, now = Date.now()) {
  const mins = Math.round((Date.parse(iso) - now) / 60_000);
  // A past time is never "now": a stale item must not read as urgent.
  const t = bt();
  if (mins < 0) return t.passed;
  if (mins === 0) return t.now;
  if (mins < 48 * 60) return inSpan(mins);
  return t.inDaysCount(Math.round(mins / 1440));
}

export function fileExt(fileName: string, mime: string) {
  const ext = /\.([a-z0-9]{2,4})$/i.exec(fileName)?.[1];
  if (ext) return ext.toUpperCase();
  if (mime === 'application/vnd.ms-outlook') return 'MSG';
  return mime === 'message/rfc822'
    ? 'EML'
    : (mime.split('/')[1]?.toUpperCase().slice(0, 4) ?? 'FILE');
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// --- uploads (REST: multipart isn't a good fit for GraphQL) ---

export interface SegmentDraft {
  carrier?: string | null;
  number?: string | null;
  fromCode?: string | null;
  fromName?: string | null;
  toCode?: string | null;
  toName?: string | null;
  departLocal: string;
  arriveLocal?: string | null;
  departTz?: string | null;
  arriveTz?: string | null;
}

export interface BookingDraft {
  type: BookingType;
  title: string;
  provider?: string | null;
  confirmationCode?: string | null;
  bookingUrl?: string | null;
  startLocal?: string | null;
  endLocal?: string | null;
  timeZone?: string | null;
  location?: string | null;
  address?: string | null;
  price?: string | null;
  currency?: string | null;
  travellers?: number | null;
  notes?: string | null;
  segments: SegmentDraft[];
  /** A rental car's details; drivers are names as the file gives them. */
  carRental?: {
    car?: string | null;
    gearbox?: 'MANUAL' | 'AUTOMATIC' | null;
    drivers: string[];
    fuelPolicy?: string | null;
    insurance?: string | null;
    pickUpInstructions?: string | null;
    dropOffLocation?: string | null;
    dropOffAddress?: string | null;
  } | null;
  fromSource: string[];
  /** Fields the importer couldn't verify against the file. */
  toCheck?: string[];
  source: BookingSource;
  attachmentId?: string | null;
  sourceName?: string | null;
}

export interface UploadResult {
  attachment: { id: string; fileName: string; mimeType: string; sizeBytes: number };
  kind: 'EMAIL' | 'PDF' | 'IMAGE';
  drafts: BookingDraft[];
}

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ACCEPT =
  '.pdf,.eml,.msg,.png,.jpg,.jpeg,application/pdf,message/rfc822,application/vnd.ms-outlook,image/png,image/jpeg';

export async function uploadBookingFile(tripId: string, file: File): Promise<UploadResult> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(bt().tooBig);
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(`/api/trips/${tripId}/attachments`, {
    method: 'POST',
    body,
    credentials: 'include',
    headers: { 'accept-language': getLocale() },
  });
  const json = (await res.json().catch(() => ({}))) as Partial<UploadResult> & { error?: string };
  if (!res.ok) throw new Error(json.error ?? bt().uploadFailed);
  return json as UploadResult;
}

// --- list/detail presentation ---

interface WhenLike {
  type: BookingType;
  startLocal?: string | null;
  endLocal?: string | null;
  travellers?: number | null;
  segments: { departLocal: string; arriveLocal?: string | null }[];
}

/** Wall-clock start used for ordering and grouping (first leg for flights/trains). */
export const startOf = (b: WhenLike) => b.segments[0]?.departLocal ?? b.startLocal ?? null;

/** One-line schedule shown on cards: "06:10 – 10:05 · 4 passengers". */
export function bookingWhen(b: WhenLike): string {
  const t = bt();
  const people = (n: number | null | undefined, words: (n: number) => string) =>
    n ? ` · ${words(n)}` : '';
  const leg = b.segments[0];
  if (leg) {
    const dep = localTime(leg.departLocal);
    const arr = localTime(leg.arriveLocal);
    if (!dep) return t.timeMissing;
    const span = arr ? `${dep} – ${arr}${dayShift(leg.departLocal, leg.arriveLocal)}` : dep;
    return (
      span +
      (b.type === 'FLIGHT'
        ? people(b.travellers, t.passengers)
        : people(b.travellers, t.travellers))
    );
  }
  if (b.type === 'STAY') {
    const inn = localDayTime(b.startLocal);
    const out = localDayTime(b.endLocal);
    if (!inn) return t.datesMissing;
    return out ? t.stayFull(inn, out) : t.stayNoOut(inn);
  }
  const start = localTime(b.startLocal);
  if (!start) return b.startLocal ? t.timeNotSet : t.dateTimeMissing;
  const end = localTime(b.endLocal);
  const more = people(b.travellers, t.people);
  // A car kept for days names the return day, or "10:00 – 14:00" would read as one afternoon.
  if (
    b.type === 'CAR_RENTAL' &&
    b.endLocal &&
    end &&
    b.endLocal.slice(0, 10) !== b.startLocal?.slice(0, 10)
  )
    return t.carReturn(start, localDayTime(b.endLocal)!) + more;
  return (end ? `${start} – ${end}` : start) + more;
}

/** Section heading for a trip day: "Fri, May 14 · Day 1" (outside the trip: no day number). */
export function dayHeading(localDateStr: string, tripStartIso: string, tripEndIso: string) {
  const day = localDay(localDateStr) ?? localDateStr;
  const n =
    Math.round((asUtc(localDateStr).getTime() - asUtc(tripStartIso).getTime()) / 86_400_000) + 1;
  const last =
    Math.round((asUtc(tripEndIso).getTime() - asUtc(tripStartIso).getTime()) / 86_400_000) + 1;
  return n >= 1 && n <= last ? `${day} · ${bt().dayN(n)}` : day;
}

/** Bookings grouped by the local day they start, in time order; undated ones last. */
export function groupByDay<T extends WhenLike>(items: T[]): { date: string | null; items: T[] }[] {
  const sorted = [...items].sort((a, b) => (startOf(a) ?? '￿').localeCompare(startOf(b) ?? '￿'));
  const groups: { date: string | null; items: T[] }[] = [];
  for (const item of sorted) {
    const date = startOf(item)?.slice(0, 10) ?? null;
    const last = groups.at(-1);
    if (last && last.date === date) last.items.push(item);
    else groups.push({ date, items: [item] });
  }
  return groups;
}

/**
 * One timetable row: a booking, or one leg of a multi-leg flight/train. A round trip shows its
 * return under the day it departs, and each leg is done on its own.
 */
export interface BookingRow<T> {
  key: string;
  booking: T;
  leg: T extends { segments: (infer S)[] } ? S | null : null;
  /** 1-based leg number, and how many legs the booking has (0 when it has none). */
  legNo: number;
  legCount: number;
  start: string | null;
  /** When the row is over: the leg's arrival, the booking's end, or else its start. */
  end: string | null;
}

export function bookingRows<
  T extends WhenLike & {
    id: string;
    segments: { departLocal: string; arriveLocal?: string | null }[];
  },
>(items: T[]): BookingRow<T>[] {
  const rows: BookingRow<T>[] = [];
  for (const b of items) {
    if (b.segments.length > 1) {
      b.segments.forEach((leg, i) =>
        rows.push({
          key: `${b.id}:${i}`,
          booking: b,
          leg: leg as BookingRow<T>['leg'],
          legNo: i + 1,
          legCount: b.segments.length,
          start: leg.departLocal,
          end: leg.arriveLocal ?? leg.departLocal,
        }),
      );
    } else {
      const leg = b.segments[0] ?? null;
      rows.push({
        key: b.id,
        booking: b,
        leg: leg as BookingRow<T>['leg'],
        legNo: leg ? 1 : 0,
        legCount: b.segments.length,
        start: startOf(b),
        end: leg ? (leg.arriveLocal ?? leg.departLocal) : (b.endLocal ?? b.startLocal ?? null),
      });
    }
  }
  return rows.sort((a, b) => (a.start ?? '￿').localeCompare(b.start ?? '￿'));
}

/** Rows grouped by the local day they start, in time order; undated ones last. */
export function groupRowsByDay<R extends { start: string | null }>(
  rows: R[],
): { date: string | null; items: R[] }[] {
  const groups: { date: string | null; items: R[] }[] = [];
  for (const row of rows) {
    const date = row.start?.slice(0, 10) ?? null;
    const last = groups.at(-1);
    if (last && last.date === date) last.items.push(row);
    else groups.push({ date, items: [row] });
  }
  return groups;
}

/** "€1,248.00" — price is a decimal string from the API. */
export function bookingPrice(
  price: string | null | undefined,
  currency: string | null | undefined,
) {
  if (!price) return null;
  try {
    return formatMoney(Number(price), currency ?? 'EUR');
  } catch {
    return `${price} ${currency ?? ''}`.trim();
  }
}

// --- directions ---

interface PlaceLike {
  type: BookingType;
  location?: string | null;
  address?: string | null;
}
interface LegPlace {
  fromCode?: string | null;
  fromName?: string | null;
}

/**
 * Google Maps directions to where you need to be: the departure airport/station for a leg,
 * otherwise the venue (name + address, so Maps finds the exact place). Null when unknown.
 */
export function directions(
  b: PlaceLike,
  leg?: LegPlace | null,
): { url: string; label: string } | null {
  let destination: string | null;
  let label = bt().directions;
  if (leg && (leg.fromCode || leg.fromName)) {
    const place = leg.fromName ?? leg.fromCode!;
    destination =
      b.type === 'FLIGHT'
        ? [leg.fromName, leg.fromCode, /airport|arpt|intl/i.test(place) ? null : 'airport']
            .filter(Boolean)
            .join(' ')
        : place;
    label = bt().directionsTo(leg.fromCode ?? leg.fromName!);
  } else {
    destination = [b.location, b.address].filter(Boolean).join(', ') || null;
  }
  if (!destination) return null;
  return {
    url: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`,
    label,
  };
}

// --- the shape of a day: what is done, what is happening now, what is next ---

/** `during`: a plan for a part of the day while that part is on, so any time until it ends. */
export type AgendaState = 'done' | 'now' | 'next' | 'during' | 'ahead' | 'untimed';
/** The states a card says with a pill. */
export type LiveState = 'now' | 'next' | 'during';

export const liveState = (state: AgendaState | undefined): LiveState | undefined =>
  state === 'now' || state === 'next' || state === 'during' ? state : undefined;

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toClock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const MIDNIGHT = '24:00';
/** Something with no end of its own counts as in progress for this long. */
const USUAL_MINUTES = 120;

interface Lasting {
  time?: string | null;
  activity?: { durationMinutes?: number | null } | null;
  booking?: {
    type: BookingType;
    endLocal?: string | null;
    segments?: readonly { departLocal?: string | null; arriveLocal?: string | null }[];
  } | null;
  segment?: { departLocal?: string | null; arriveLocal?: string | null } | null;
}

/**
 * When something on `date` ("YYYY-MM-DD") ends, as "HH:MM" that day ("24:00" when it runs past
 * midnight): a plan's own length, else its booking's end or its leg's arrival. Null when nobody
 * said. A stay or a rental car has no end here: its row is only the check-in or the pick-up.
 */
export function endsAt(item: Lasting, date: string): string | null {
  if (!item.time) return null;
  if (item.activity?.durationMinutes) {
    const end = toClock(toMinutes(item.time) + item.activity.durationMinutes);
    return end < MIDNIGHT ? end : MIDNIGHT;
  }
  const b = item.booking;
  if (!b || b.type === 'STAY' || b.type === 'CAR_RENTAL') return null;
  const start = `${date}T${item.time}`;
  const legs = item.segment ? [item.segment] : (b.segments ?? []);
  const end = legs.length
    ? legs.find((l) => l.departLocal?.slice(0, 16) === start)?.arriveLocal
    : b.endLocal;
  if (!end || end.slice(0, 16) <= start || end.length < 16) return null;
  return end.slice(0, 10) > date ? MIDNIGHT : end.slice(11, 16);
}

/** An `endsAt` worth saying: null past midnight, where it's only a stand-in. */
export const shownEnd = (end: string | null | undefined): string | null =>
  end && end < MIDNIGHT ? end : null;

/**
 * State of each agenda row (rows are in time order). `now` is "HH:MM" on that day, 'past' for a
 * day that is over, '' for one still ahead. A started row is **in progress** until its end
 * (`endsAt`, or two hours when nobody said), whatever starts meanwhile, so two can be on at once;
 * the first row not yet started is next. `out` marks the rows the viewer said they're not joining:
 * next is always something they are. It takes the whole day, also when some rows are out of sight
 * (My plans).
 *
 * A row with a part of the day (`part`) instead of a time can be next before that part starts and
 * is done once it's over; in between nobody said when, so it is `during`: neither Now nor Next.
 */
export function agendaStates(
  rows: readonly { time?: string | null; end?: string | null; part?: PartOfDay | null }[],
  now: string,
  out: readonly boolean[] = [],
): AgendaState[] {
  const starts = rows.map((r) => r.time ?? (r.part ? PART_OF_DAY[r.part].from : null));
  if (now === 'past') return starts.map((s) => (s ? 'done' : 'untimed'));
  if (!now) return starts.map((s) => (s ? 'ahead' : 'untimed'));
  const nextIdx = starts.findIndex((s, i) => !!s && s > now && !out[i]);
  return rows.map(({ time, end, part }, i) => {
    const start = starts[i];
    if (!start) return 'untimed';
    if (i === nextIdx) return 'next';
    if (start > now) return 'ahead';
    if (!time) return now < PART_OF_DAY[part!].until ? 'during' : 'done';
    return now < (end ?? toClock(toMinutes(time) + USUAL_MINUTES)) ? 'now' : 'done';
  });
}

/**
 * Today's plans for the part of the day that's on, for the board: when that part ends, the first
 * two, and how many more there are. Null when there are none the viewer is in on.
 */
export function duringPart<R extends { activity?: { partOfDay?: PartOfDay | null } | null }>(
  rows: readonly R[],
  states: readonly AgendaState[],
  out: readonly boolean[],
): { end: string; plans: R[]; more: number } | null {
  const on = rows.filter((_, i) => states[i] === 'during' && !out[i]);
  const part = on[0]?.activity?.partOfDay;
  return part
    ? { end: partEnd(part), plans: on.slice(0, 2), more: Math.max(0, on.length - 2) }
    : null;
}

/** Whether a plan on today is already over by `now` ("HH:MM"), so it goes under what's done earlier. */
export const isOver = (plan: PlanTime & { durationMinutes?: number | null }, now: string) => {
  const end = endsAt({ time: plan.startTime, activity: plan }, '');
  return agendaStates([{ time: plan.startTime, end, part: plan.partOfDay }], now)[0] === 'done';
};

/** "in 45 min" / "in 3 h 20 min" between two "HH:MM" times on the same day. */
export function untilTime(now: string, time: string): string {
  const mins = toMinutes(time) - toMinutes(now);
  if (mins <= 0) return bt().now;
  return inSpan(mins);
}

/** "2027-05-19T15:10" — an instant as wall-clock time in `timeZone`. */
export function wallClock(iso: string, timeZone: string): string {
  const d = new Date(iso);
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(d)
        .map((x) => [x.type, x.value]),
    );
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch {
    return d.toISOString().slice(0, 16);
  }
}

/** Calendar days from `a` to `b` ("YYYY-MM-DD"). */
export const daysFrom = (a: string, b: string) =>
  Math.round((asUtc(b).getTime() - asUtc(a).getTime()) / 86_400_000);

/** "today", "tomorrow" or "in 12 days" — whole calendar days, not hours. */
export function inDays(from: string, to: string): string {
  const n = daysFrom(from, to);
  const t = bt();
  return n <= 0 ? t.today : n === 1 ? t.tomorrow : t.inDaysCount(n);
}

export interface ReminderTiming {
  kind: string;
  fireAt: string;
  targetAt: string;
}

/**
 * When a reminder's moment is, in words people use: "in 40 min" within 12 hours, otherwise the
 * day ("Today", "Tomorrow", "Thu, Nov 19"). The moment is when check-in opens, or the thing itself
 * (leave by, check-out, start), whose title already carries the time, so only check-in adds it.
 */
export function reminderWhen(r: ReminderTiming, timeZone: string, now = Date.now()): string {
  const checkIn = r.kind === 'CHECK_IN_OPENS';
  const at = checkIn ? r.fireAt : r.targetAt;
  const ms = Date.parse(at) - now;
  if (ms < 0) return checkIn ? bt().openNow : bt().Now;
  if (ms < 12 * 3_600_000) return countdown(at, now);
  const local = wallClock(at, timeZone);
  const today = wallClock(new Date(now).toISOString(), timeZone).slice(0, 10);
  const n = daysFrom(today, local.slice(0, 10));
  const day = n === 0 ? bt().Today : n === 1 ? bt().Tomorrow : localDay(local)!;
  return checkIn ? `${day} · ${local.slice(11, 16)}` : day;
}

/**
 * Each booking said once on Today. Reminders about the booking on the board fold into the board
 * as one line (its soonest, skipping "leave for the airport": the board shows Leave by itself);
 * every other reminder, soonest first (the server sorts by when they fire), is for the phone
 * strip and the Reminders panel.
 */
export function splitReminders<R extends { kind: string; booking: { id: string } }>(
  reminders: R[],
  boardBookingId: string | null,
): { board: R | undefined; others: R[] } {
  const own = (r: R) => boardBookingId !== null && r.booking.id === boardBookingId;
  return {
    board: reminders.find((r) => own(r) && r.kind !== 'LEAVE_FOR_AIRPORT'),
    others: reminders.filter((r) => !own(r)),
  };
}

/** The API's `missingFields` in words: "departure time and check-out". */
export function missingList(fields: readonly string[]): string {
  const t = bt();
  return t.and(fields.map((f) => t.missing[f] ?? f));
}
