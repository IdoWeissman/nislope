/**
 * Every string the web and phone app show, in English and Hebrew (rules §1.8). Each area file
 * holds both languages side by side; the Hebrew object is typed as the English one, so a missing
 * or misnamed key fails the type check. Plain TypeScript, shared by both apps.
 */
import account from './areas/account';
import assistant from './areas/assistant';
import auth from './areas/auth';
import bookingText from './areas/bookingText';
import bookings from './areas/bookings';
import categories from './areas/categories';
import common from './areas/common';
import expenses from './areas/expenses';
import format from './areas/format';
import itinerary from './areas/itinerary';
import members from './areas/members';
import overview from './areas/overview';
import proposals from './areas/proposals';
import settings from './areas/settings';
import shell from './areas/shell';
import trips from './areas/trips';
import update from './areas/update';
import wallet from './areas/wallet';
import { getLocale, type Locale } from './locale';
import type { Translation } from './translation';

const areas = {
  common,
  format,
  shell,
  auth,
  trips,
  settings,
  update,
  bookingText,
  overview,
  expenses,
  categories,
  bookings,
  itinerary,
  proposals,
  members,
  assistant,
  account,
  wallet,
};

type Areas = typeof areas;
export type Messages = { [K in keyof Areas]: Translation<Areas[K]['en']> };

const build = (locale: Locale) =>
  Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v[locale]])) as Messages;

const catalogs: Record<Locale, Messages> = { en: build('en'), he: build('he') };

/** The strings for a language (default: the current one). */
export const messagesFor = (locale: Locale = getLocale()): Messages => catalogs[locale];
