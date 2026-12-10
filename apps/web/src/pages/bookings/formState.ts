import type { BookingInput, BookingType, Gearbox } from '../../gql/graphql';
import { localDate, localTime, type BookingDraft, type SegmentDraft } from '../../lib/bookings';

/** Editable state: dates and times split for the pickers. */
export interface LegState {
  number: string;
  from: string;
  to: string;
  departDate: string;
  departTime: string;
  arriveDate: string;
  arriveTime: string;
  departTz: string | null;
  arriveTz: string | null;
  carrier: string | null;
}

/** A rental car's details; drivers are trip members. */
export interface CarState {
  car: string;
  gearbox: Gearbox | '';
  driverIds: string[];
  /** Driver names read from a file that match no trip member, shown as a hint. */
  unmatchedDrivers: string[];
  fuelPolicy: string;
  insurance: string;
  pickUpInstructions: string;
  dropOffLocation: string;
  dropOffAddress: string;
}

export interface TripPerson {
  id: string;
  name: string;
}

/**
 * Pairs driver names read from a file with trip members: a full name, or a first name that only
 * one member has. Names that pair with no one, or with someone already paired, are left over.
 */
export function matchDrivers(names: string[], members: TripPerson[]) {
  const norm = (v: string) => v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  const ids: string[] = [];
  const unmatched: string[] = [];
  for (const name of names) {
    const n = norm(name);
    let hit = members.filter((m) => norm(m.name) === n);
    if (hit.length === 0) {
      const firstOf = (v: string) => norm(v).split(' ')[0];
      hit = members.filter((m) => firstOf(m.name) === firstOf(n));
    }
    const id = hit.length === 1 ? hit[0]!.id : null;
    if (id && !ids.includes(id)) ids.push(id);
    else unmatched.push(name.trim());
  }
  return { ids, unmatched };
}

/** What a draft or a saved booking carries about the car. */
export interface CarSource {
  car?: string | null;
  gearbox?: Gearbox | null;
  drivers?: (string | { id: string; name: string })[] | null;
  fuelPolicy?: string | null;
  insurance?: string | null;
  pickUpInstructions?: string | null;
  dropOffLocation?: string | null;
  dropOffAddress?: string | null;
}

export function carStateFrom(c: CarSource | null | undefined, members: TripPerson[]): CarState {
  const drivers = c?.drivers ?? [];
  const names = drivers.filter((d): d is string => typeof d === 'string');
  const { ids, unmatched } = matchDrivers(names, members);
  const saved = drivers.flatMap((d) => (typeof d === 'string' ? [] : [d.id]));
  return {
    car: c?.car ?? '',
    gearbox: c?.gearbox ?? '',
    driverIds: [...saved, ...ids.filter((id) => !saved.includes(id))],
    unmatchedDrivers: unmatched,
    fuelPolicy: c?.fuelPolicy ?? '',
    insurance: c?.insurance ?? '',
    pickUpInstructions: c?.pickUpInstructions ?? '',
    dropOffLocation: c?.dropOffLocation ?? '',
    dropOffAddress: c?.dropOffAddress ?? '',
  };
}

export interface BookingFormState {
  type: BookingType;
  title: string;
  provider: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  timeZone: string | null;
  location: string;
  address: string;
  confirmationCode: string;
  bookingUrl: string;
  price: string;
  currency: string;
  travellers: string;
  notes: string;
  legs: LegState[];
  /** Used when the type is a car rental. */
  car: CarState;
  /** Fields that came from the uploaded file. */
  fromSource: string[];
  /** Fields read from the file that the importer couldn't verify. */
  toCheck: string[];
}

const legFrom = (s: SegmentDraft): LegState => ({
  number: s.number ?? '',
  from: s.fromCode ?? s.fromName ?? '',
  to: s.toCode ?? s.toName ?? '',
  departDate: localDate(s.departLocal),
  departTime: localTime(s.departLocal) ?? '',
  arriveDate: localDate(s.arriveLocal),
  arriveTime: localTime(s.arriveLocal) ?? '',
  departTz: s.departTz ?? null,
  arriveTz: s.arriveTz ?? null,
  carrier: s.carrier ?? null,
});

export function formStateFrom(
  d: Omit<Partial<BookingDraft>, 'carRental'> & {
    type: BookingType;
    title: string;
    carRental?: CarSource | null;
  },
  currency: string,
  members: TripPerson[] = [],
): BookingFormState {
  return {
    type: d.type,
    title: d.title ?? '',
    provider: d.provider ?? '',
    startDate: localDate(d.startLocal),
    startTime: localTime(d.startLocal) ?? '',
    endDate: localDate(d.endLocal),
    endTime: localTime(d.endLocal) ?? '',
    timeZone: d.timeZone ?? null,
    location: d.location ?? '',
    address: d.address ?? '',
    confirmationCode: d.confirmationCode ?? '',
    bookingUrl: d.bookingUrl ?? '',
    price: d.price ?? '',
    currency: d.currency ?? currency,
    travellers: d.travellers ? String(d.travellers) : '',
    notes: d.notes ?? '',
    legs: (d.segments ?? []).map(legFrom),
    car: carStateFrom(d.carRental, members),
    fromSource: d.fromSource ?? [],
    toCheck: d.toCheck ?? [],
  };
}

const join = (date: string, time: string) => (date ? (time ? `${date}T${time}` : date) : null);
const airportish = (v: string) => /^[A-Za-z]{3}$/.test(v.trim());

export function toBookingInput(f: BookingFormState): BookingInput {
  const hasLegs = (f.type === 'FLIGHT' || f.type === 'TRANSPORT') && f.legs.length > 0;
  return {
    type: f.type,
    title: f.title,
    provider: f.provider || null,
    startLocal: hasLegs ? null : join(f.startDate, f.startTime),
    endLocal: hasLegs ? null : join(f.endDate, f.endTime),
    timeZone: f.timeZone,
    location: f.location || null,
    address: f.address || null,
    confirmationCode: f.confirmationCode || null,
    bookingUrl: f.bookingUrl || null,
    price: f.price ? f.price.replace(',', '.') : null,
    currency: f.price ? f.currency : null,
    travellers: f.travellers ? Number(f.travellers) : null,
    notes: f.notes || null,
    carRental:
      f.type === 'CAR_RENTAL'
        ? {
            car: f.car.car || null,
            gearbox: f.car.gearbox || null,
            driverIds: f.car.driverIds,
            fuelPolicy: f.car.fuelPolicy || null,
            insurance: f.car.insurance || null,
            pickUpInstructions: f.car.pickUpInstructions || null,
            dropOffLocation: f.car.dropOffLocation || null,
            dropOffAddress: f.car.dropOffAddress || null,
          }
        : null,
    segments: hasLegs
      ? f.legs
          .filter((l) => l.departDate)
          .map((l) => ({
            carrier: l.carrier,
            number: l.number || null,
            fromCode: airportish(l.from) ? l.from.toUpperCase() : null,
            fromName: airportish(l.from) ? null : l.from || null,
            toCode: airportish(l.to) ? l.to.toUpperCase() : null,
            toName: airportish(l.to) ? null : l.to || null,
            departLocal: join(l.departDate, l.departTime)!,
            arriveLocal: join(l.arriveDate, l.arriveTime),
            departTz: l.departTz,
            arriveTz: l.arriveTz,
          }))
      : [],
  };
}

/** What still needs filling in (mirrors the API's missingFields). */
export function formProblems(f: BookingFormState): string[] {
  const p: string[] = [];
  if (!f.title.trim()) p.push('title');
  const legs = (f.type === 'FLIGHT' || f.type === 'TRANSPORT') && f.legs.length > 0;
  if (legs ? !f.legs[0]!.departDate : !f.startDate) p.push('start');
  return p;
}
