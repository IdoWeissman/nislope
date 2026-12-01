/**
 * Booking and agenda rules shared with the web app (apps/web/src/lib/bookings.ts), so "Leave by",
 * countdowns and the done / now / next states read the same on the phone.
 */
export {
  BOOKING_TYPES,
  agendaStates,
  countdown,
  dayShift,
  daysFrom,
  directions,
  duration,
  inDays,
  leaveBy,
  localDay,
  localTime,
  reminderWhen,
  splitReminders,
  untilTime,
  type AgendaState,
} from '../../../web/src/lib/bookings';

/** Pins at the same spot fan out on a small circle, as on the web map. */
export { spread } from '../../../web/src/pages/itinerary/mapPins';
