import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { localDay } from './shared';

export interface StripDay {
  stay?: {
    night: number;
    nights: number;
    isCheckIn: boolean;
    isCheckOut: boolean;
    booking: { id: string; title: string };
  } | null;
  carRental?: {
    day: number;
    days: number;
    isPickUp: boolean;
    isDropOff: boolean;
    booking: { id: string; title: string; endLocal?: string | null };
  } | null;
}

export interface DayStrip {
  bookingId: string;
  code: 'STAY' | 'CAR';
  text: string;
  /** What a screen reader hears first: the chip is decorative. */
  label: string;
}

/**
 * The lines above a phone day's timetable (rules §2 · M1–M4 App Itinerary): where the group sleeps
 * ("Night 3 of 5 · Casa do Largo") and the rental car it has ("Day 2 of 3 · Car rental · Hertz ·
 * return Sun, Dec 13"). Not on check-in, check-out, pick-up or return days: those are timetable
 * rows already.
 */
export function dayStrips(day: StripDay | null | undefined): DayStrip[] {
  const t = messagesFor().itinerary.strips;
  const out: DayStrip[] = [];
  const stay = day?.stay;
  if (stay && !stay.isCheckIn && !stay.isCheckOut) {
    const text = t.night(Math.max(stay.night, 1), stay.nights, stay.booking.title);
    out.push({ bookingId: stay.booking.id, code: 'STAY', text, label: `${t.stay}${text}` });
  }
  const car = day?.carRental;
  if (car && !car.isPickUp && !car.isDropOff) {
    const returns = localDay(car.booking.endLocal);
    const text = t.carDay(car.day, car.days, car.booking.title, returns);
    out.push({ bookingId: car.booking.id, code: 'CAR', text, label: `${t.car}${text}` });
  }
  return out;
}
