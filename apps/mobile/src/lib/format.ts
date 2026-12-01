/**
 * Formatting is shared with the web app so a date or an amount reads the same on both
 * (rules §1.7). These helpers are plain TypeScript with no browser APIs.
 */
export {
  currencySymbol,
  daysUntil,
  formatDateRange,
  formatDay,
  formatDayShort,
  formatMoney,
  formatRelative,
  isPast,
  nowHHMM,
  todayIn,
  toNumber,
} from '../../../web/src/lib/format';
