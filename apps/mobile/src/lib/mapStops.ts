import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { BOOKING_TYPES, whenText, type PartOfDay } from './shared';

/** A place as the API sends it. */
export interface MapPlace {
  id: string;
  googlePlaceId: string;
  lat: number;
  lng: number;
}

/** One thing on the map: a stop of the chosen day, an idea without a day, or the stay. */
export interface MapStop {
  key: string;
  kind: 'stop' | 'idea' | 'stay';
  title: string;
  /** What the plate says: the stop number, "IDEA" or "STAY". */
  mark: string;
  /** A booked event's type code, e.g. "SHOW". */
  code?: string;
  time: string | null;
  place: MapPlace;
}

export interface MapSection {
  id: string;
  label: string;
  stops: MapStop[];
}

type BookingType = keyof typeof BOOKING_TYPES;

/** The parts of an agenda row the map needs (the server's time order is kept). */
export interface MapAgendaItem {
  kind: 'BOOKING' | 'CHECK_IN' | 'CHECK_OUT' | 'PICK_UP' | 'DROP_OFF' | 'ACTIVITY';
  time?: string | null;
  title: string;
  booking?: { id: string; type: BookingType; place?: MapPlace | null } | null;
  activity?: {
    id: string;
    partOfDay?: PartOfDay | null;
    place?: MapPlace | null;
    booking?: { place?: MapPlace | null } | null;
  } | null;
}

export interface MapIdea {
  id: string;
  title: string;
  startTime?: string | null;
  partOfDay?: PartOfDay | null;
  place?: MapPlace | null;
}

/**
 * What the phone map shows for one day (rules §2 Itinerary · Map, M1–M4): the stay, the day's stops
 * numbered in time order (plans and booked events together, as the agenda lays them out), and the
 * ideas without a day. Flights and trains have no single place; plans without a place are counted
 * so the screen can say why they're missing.
 */
export function mapStops({
  dayLabel,
  agenda,
  stay,
  ideas,
}: {
  dayLabel: string;
  agenda: readonly MapAgendaItem[];
  stay: { id: string; title: string; place?: MapPlace | null } | null;
  ideas: readonly MapIdea[];
}) {
  const stops: MapStop[] = [];
  const sections: MapSection[] = [];
  let offMap = 0;

  if (stay?.place) {
    const s: MapStop = {
      key: `stay-${stay.id}`,
      kind: 'stay',
      title: stay.title,
      mark: 'STAY',
      time: null,
      place: stay.place,
    };
    stops.push(s);
    sections.push({ id: 'stay', label: messagesFor().itinerary.mapView.staying, stops: [s] });
  }

  const day: MapStop[] = [];
  for (const a of agenda) {
    // Check-in and check-out are the stay, which already has its own plate.
    if (a.kind === 'CHECK_IN' || a.kind === 'CHECK_OUT') continue;
    // A rental car's drop-off may be somewhere else than its pick-up desk (the booking's place).
    if (a.kind === 'DROP_OFF') continue;
    if (a.kind === 'BOOKING' || a.kind === 'PICK_UP') {
      const b = a.booking;
      if (!b?.place) continue; // flights and trains have no single place
      day.push({
        key: `booking-${b.id}`,
        kind: 'stop',
        title: a.title,
        mark: String(day.length + 1),
        code: BOOKING_TYPES[b.type].code,
        time: a.time ?? null,
        place: b.place,
      });
      continue;
    }
    const plan = a.activity;
    if (!plan) continue;
    // A plan that stands for a booking is where the booking is, if the plan has no place.
    const place = plan.place ?? plan.booking?.place ?? a.booking?.place;
    if (!place) {
      offMap++;
      continue;
    }
    day.push({
      key: plan.id,
      kind: 'stop',
      title: a.title,
      mark: String(day.length + 1),
      code: a.booking ? BOOKING_TYPES[a.booking.type].code : undefined,
      time: whenText({ startTime: a.time, partOfDay: plan.partOfDay }),
      place,
    });
  }
  if (day.length) {
    stops.push(...day);
    sections.push({ id: 'day', label: dayLabel, stops: day });
  }

  const idea: MapStop[] = [];
  for (const i of ideas) {
    if (!i.place) {
      offMap++;
      continue;
    }
    idea.push({
      key: i.id,
      kind: 'idea',
      title: i.title,
      mark: 'IDEA',
      time: whenText(i),
      place: i.place,
    });
  }
  if (idea.length) {
    stops.push(...idea);
    sections.push({ id: 'ideas', label: messagesFor().itinerary.mapView.ideasNoDay, stops: idea });
  }

  return { stops, sections, offMap };
}

/** Google Maps for a place, opened from the list (the app or the browser, whichever is there). */
export function mapsUrl(place: MapPlace, title: string) {
  const q = encodeURIComponent(title);
  return `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${encodeURIComponent(place.googlePlaceId)}`;
}

/** Google's price levels (0–4) in words, as the web's place sheet says them. */
export const priceWords = () => messagesFor().itinerary.place.prices;
