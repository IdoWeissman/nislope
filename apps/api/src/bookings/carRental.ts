import type { Prisma } from '../generated/prisma/client.js';

export type Gearbox = 'MANUAL' | 'AUTOMATIC';

/** A car rental's details as stored in `Booking.details.carRental`. Drivers are trip member ids. */
export interface CarRentalStored {
  dropOffLocation: string | null;
  dropOffAddress: string | null;
  car: string | null;
  gearbox: Gearbox | null;
  driverIds: string[];
  fuelPolicy: string | null;
  insurance: string | null;
  pickUpInstructions: string | null;
}

export interface CarRentalInputLike {
  dropOffLocation?: string | null;
  dropOffAddress?: string | null;
  car?: string | null;
  gearbox?: Gearbox | null;
  driverIds?: readonly string[] | null;
  fuelPolicy?: string | null;
  insurance?: string | null;
  pickUpInstructions?: string | null;
}

export class CarRentalInputError extends Error {}

const TEXT_FIELDS = [
  ['dropOffLocation', 'Drop-off place', 200],
  ['dropOffAddress', 'Drop-off address', 300],
  ['car', 'Car', 120],
  ['fuelPolicy', 'Fuel policy', 200],
  ['insurance', 'Insurance', 500],
  ['pickUpInstructions', 'Pick-up instructions', 1000],
] as const;

export const MAX_DRIVERS = 8;

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The stored details, or null when there are none. Tolerates anything in the JSON column. */
export function readCarRental(
  details: Prisma.JsonValue | null | undefined,
): CarRentalStored | null {
  const raw =
    details && typeof details === 'object' && !Array.isArray(details)
      ? (details as Record<string, unknown>).carRental
      : null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const gearbox = r.gearbox === 'MANUAL' || r.gearbox === 'AUTOMATIC' ? r.gearbox : null;
  const driverIds = Array.isArray(r.driverIds)
    ? r.driverIds.filter((x): x is string => typeof x === 'string')
    : [];
  const out: CarRentalStored = {
    dropOffLocation: str(r.dropOffLocation),
    dropOffAddress: str(r.dropOffAddress),
    car: str(r.car),
    gearbox,
    driverIds,
    fuelPolicy: str(r.fuelPolicy),
    insurance: str(r.insurance),
    pickUpInstructions: str(r.pickUpInstructions),
  };
  return isEmpty(out) ? null : out;
}

const isEmpty = (c: CarRentalStored) =>
  !c.driverIds.length && Object.entries(c).every(([k, v]) => k === 'driverIds' || v === null);

/** Trims and checks the input; member checks for drivers happen where the trip is known. */
export function cleanCarRental(input: CarRentalInputLike): CarRentalStored {
  const out = {
    gearbox: input.gearbox ?? null,
    driverIds: [...new Set(input.driverIds ?? [])],
  } as CarRentalStored;
  for (const [key, label, max] of TEXT_FIELDS) {
    const v = str(input[key]);
    if (v && v.length > max)
      throw new CarRentalInputError(`${label} can be at most ${max} characters.`);
    out[key] = v;
  }
  if (out.driverIds.length > MAX_DRIVERS)
    throw new CarRentalInputError(`A car rental can list at most ${MAX_DRIVERS} drivers.`);
  return out;
}

/**
 * The booking's new `details`: car details go in for car rentals and come out for other types.
 * `undefined` input keeps what is saved (a client that doesn't send car fields loses nothing).
 * Returns undefined when nothing changes.
 */
export function nextDetails(
  existing: Prisma.JsonValue | null | undefined,
  type: string,
  carRental: CarRentalStored | undefined,
): Prisma.InputJsonValue | typeof DB_NULL | undefined {
  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? { ...(existing as Record<string, Prisma.JsonValue>) }
      : {};
  if (type !== 'CAR_RENTAL') {
    if (!('carRental' in base)) return undefined;
    delete base.carRental;
  } else {
    if (carRental === undefined) return undefined;
    if (isEmpty(carRental)) delete base.carRental;
    else base.carRental = carRental as unknown as Prisma.JsonObject;
  }
  return Object.keys(base).length ? (base as Prisma.InputJsonObject) : DB_NULL;
}

/** Stands for SQL NULL; the caller maps it to Prisma.DbNull (kept out of this pure module). */
export const DB_NULL = Symbol('DbNull');
