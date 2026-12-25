import type { PlaceDetails, PlacesClient, PlanInfo } from './google.js';

/**
 * A stand-in for Google Places with a few fixed Lisbon places (`PLACES_DRIVER=demo`), so CI
 * screenshots and a local setup without a key can show places on the map and their details. Never
 * calls Google; refused in production (config.ts). The demo seed attaches these places to the
 * Lisbon trip when the driver is on (prisma/seed.ts).
 */

type Hours = { days: number[]; open: string; close: string };

interface DemoPlace {
  googlePlaceId: string;
  name: string;
  address: string;
  kind: string;
  primaryType: string;
  lat: number;
  lng: number;
  rating: number;
  ratingCount: number;
  priceLevel: number | null;
  /** Lisbon wall-clock hours; days counted from Sunday = 0, as Google does. */
  hours: Hours[];
  website: string | null;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export const DEMO_PLACES: DemoPlace[] = [
  {
    googlePlaceId: 'demo_pena_palace',
    name: 'Pena Palace',
    address: 'Estrada da Pena, 2710-609 Sintra, Portugal',
    kind: 'Historical landmark',
    primaryType: 'historical_landmark',
    lat: 38.7876,
    lng: -9.3906,
    rating: 4.6,
    ratingCount: 98214,
    priceLevel: null,
    hours: [{ days: EVERY_DAY, open: '09:30', close: '18:30' }],
    website: 'https://www.parquesdesintra.pt/',
  },
  {
    googlePlaceId: 'demo_casa_da_saudade',
    name: 'Casa da Saudade',
    address: 'Rua da Rosa 21, 1200-385 Lisboa, Portugal',
    kind: 'Live music venue',
    primaryType: 'live_music_venue',
    lat: 38.7128,
    lng: -9.1452,
    rating: 4.7,
    ratingCount: 1873,
    priceLevel: 2,
    hours: [{ days: [0, 2, 3, 4, 5, 6], open: '19:30', close: '23:59' }],
    website: null,
  },
  {
    googlePlaceId: 'demo_casa_do_largo',
    name: 'Casa do Largo, Alfama',
    address: 'Rua dos Remédios 42, 1100-441 Lisboa, Portugal',
    kind: 'Apartment rental',
    primaryType: 'lodging',
    lat: 38.7118,
    lng: -9.1278,
    rating: 4.8,
    ratingCount: 212,
    priceLevel: null,
    hours: [],
    website: null,
  },
  {
    googlePlaceId: 'demo_castelo_sao_jorge',
    name: 'Castelo de São Jorge',
    address: 'R. de Santa Cruz do Castelo, 1100-129 Lisboa, Portugal',
    kind: 'Castle',
    primaryType: 'castle',
    lat: 38.7139,
    lng: -9.1335,
    rating: 4.5,
    ratingCount: 87650,
    priceLevel: null,
    hours: [{ days: EVERY_DAY, open: '09:00', close: '21:00' }],
    website: 'https://castelodesaojorge.pt/',
  },
  {
    googlePlaceId: 'demo_jeronimos',
    name: 'Jerónimos Monastery',
    address: 'Praça do Império 1400-206, 1400-206 Lisboa, Portugal',
    kind: 'Monastery',
    primaryType: 'tourist_attraction',
    lat: 38.6979,
    lng: -9.2068,
    rating: 4.6,
    ratingCount: 76402,
    priceLevel: null,
    hours: [{ days: [0, 2, 3, 4, 5, 6], open: '09:30', close: '18:00' }],
    website: 'https://www.museusemonumentos.pt/',
  },
  {
    googlePlaceId: 'demo_torre_de_belem',
    name: 'Belém Tower',
    address: 'Av. Brasília, 1400-038 Lisboa, Portugal',
    kind: 'Monument',
    primaryType: 'monument',
    lat: 38.6916,
    lng: -9.216,
    rating: 4.5,
    ratingCount: 81230,
    priceLevel: null,
    hours: [],
    website: null,
  },
];

const byId = new Map(DEMO_PLACES.map((p) => [p.googlePlaceId, p]));
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "09:30" → "9:30 AM", as Google writes hours. */
function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** One line per weekday, Monday first ("Monday: 9:30 AM – 6:30 PM", or "Monday: Closed"). */
export function weekdayLines(hours: Hours[]): string[] {
  if (hours.length === 0) return [];
  return [1, 2, 3, 4, 5, 6, 0].map((day) => {
    const h = hours.find((x) => x.days.includes(day));
    return `${DAY_NAMES[day]}: ${h ? `${clock(h.open)} – ${clock(h.close)}` : 'Closed'}`;
  });
}

/** Whether the place is open at `now`, in Lisbon time. */
export function openAt(hours: Hours[], now: Date): boolean | null {
  if (hours.length === 0) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const time = `${get('hour')}:${get('minute')}`;
  return hours.some((h) => h.days.includes(day) && h.open <= time && time < h.close);
}

function periods(hours: Hours[]): PlanInfo['periods'] {
  return hours.flatMap((h) =>
    h.days.map((day) => {
      const [oh, om] = h.open.split(':').map(Number) as [number, number];
      const [ch, cm] = h.close.split(':').map(Number) as [number, number];
      return { open: { day, hour: oh, minute: om }, close: { day, hour: ch, minute: cm } };
    }),
  );
}

export function demoPlaces(now: () => Date = () => new Date()): PlacesClient {
  return {
    async search(query) {
      const q = query.toLowerCase();
      return DEMO_PLACES.filter((p) => q.includes(p.name.split(',')[0]!.toLowerCase())).map(
        (p) => ({
          googlePlaceId: p.googlePlaceId,
          name: p.name,
          address: p.address,
          kind: p.kind,
          lat: p.lat,
          lng: p.lng,
        }),
      );
    },
    async location(googlePlaceId) {
      const p = byId.get(googlePlaceId);
      return p ? { lat: p.lat, lng: p.lng } : null;
    },
    async details(googlePlaceId): Promise<PlaceDetails | null> {
      const p = byId.get(googlePlaceId);
      if (!p) return null;
      return {
        googlePlaceId: p.googlePlaceId,
        name: p.name,
        address: p.address,
        kind: p.kind,
        lat: p.lat,
        lng: p.lng,
        rating: p.rating,
        ratingCount: p.ratingCount,
        priceLevel: p.priceLevel,
        openingHours: weekdayLines(p.hours),
        openNow: openAt(p.hours, now()),
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}`,
        website: p.website,
        photoName: null,
        photoAuthors: [],
      };
    },
    async photoUrl() {
      return null;
    },
    async planInfo(googlePlaceId) {
      const p = byId.get(googlePlaceId);
      return p ? { primaryType: p.primaryType, periods: periods(p.hours) } : null;
    },
  };
}
