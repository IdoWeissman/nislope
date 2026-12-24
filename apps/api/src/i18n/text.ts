import { prefixed, type Locale } from './locale.js';

/**
 * Words the API writes itself: reminders, day-plan notes and emails. The web and app catalogs
 * (apps/web/src/lib/i18n) use the same voice; keep the two in step.
 */
const en = {
  reminders: {
    /** "Fri, May 14 at 06:10" */
    at: (day: string, time: string) => `${day} at ${time}`,
    checkInOpens: 'Online check-in opens',
    departs: (label: string, when: string) => `${label} · departs ${when}`,
    leaveForAirport: (time: string) => `Leave for the airport by ${time}`,
    leaveBody: (label: string, time: string) =>
      `${label} departs at ${time}. Recommended 2 h 30 min before.`,
    checkOut: (time: string) => `Check out by ${time}`,
    returnCar: (time: string) => `Return the car by ${time}`,
    flightSameDay: (flight: string) => `Your flight ${flight} the same day.`,
    flightDeparts: (number: string | null, time: string) =>
      `${number ? `${number} ` : ''}departs at ${time}`,
    pickUpCar: (time: string) => `Pick up the car at ${time}`,
    startsAt: (title: string, time: string) => `${title} starts at ${time}`,
    ref: (code: string) => `Ref. ${code}`,
    emailFooter: (link: string) =>
      `Open the trip: ${link}\n\nYou can turn these emails off in Calendar & reminders.`,
  },
  plan: {
    weekdays: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'],
    closedOn: (weekday: string) => `Closed on ${weekday}`,
    closesAt: (time: string) => `Closes at ${time}`,
    opensAt: (time: string) => `Opens at ${time}`,
    closedAfter: (time: string) => `Closed after ${time}`,
    /** "1 h 20 min", "45 min" */
    duration: (h: number, m: number) => (h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`),
    modes: { WALK: 'walk', TRANSIT: 'by transit', DRIVE: 'drive' },
    leg: (duration: string, mode: string, estimated: boolean) =>
      `${estimated ? 'about ' : ''}${duration} ${mode}`,
    startsBefore: (prev: string, time: string) => `Starts before ${prev} ends (${time})`,
    tight: (leg: string, prev: string, gap: string) =>
      `${leg} from ${prev}, but only ${gap} between them`,
    longTravel: (leg: string, prev: string | null) =>
      `${leg}${prev ? ` from ${prev}` : ' from where you stay'}`,
    closed: (why: string, from: string, until: string) => `${why} (planned ${from}–${until})`,
    beforeFree: (reason: string) => `Before you're free: ${reason}`,
    tooLate: (reason: string) => `Too late: ${reason}`,
    clashes: (title: string, from: string, until: string) =>
      `Clashes with ${title} (${from}–${until})`,
    noRoom: {
      MORNING: 'No room left for it in the morning',
      AFTERNOON: 'No room left for it in the afternoon',
      EVENING: 'No room left for it in the evening',
    },
    runsOver: {
      MORNING: 'Runs past 12:00',
      AFTERNOON: 'Runs past 18:00',
      EVENING: 'Runs past midnight',
    },
    paces: { RELAXED: 'relaxed', BALANCED: 'balanced', PACKED: 'packed' },
    packed: (stops: number, out: string | null, pace: string) =>
      `${stops} activities${out ? ` and ${out} out` : ''} — a lot for a ${pace} pace`,
    noLunch: 'No time for lunch between 11:30 and 14:30',
    problems: (n: number) => (n === 1 ? 'a timing problem' : `${n} timing problems`),
    nothingToOrder: 'There’s nothing to re-order: it needs two stops with a place.',
    alreadyGood: 'This day is already in a good order.',
    fixes: (problems: string, saved: string | null) =>
      `Fixes ${problems}${saved ? ` and saves ${saved} of travel` : ''}`,
    saves: (saved: string) => `Saves ${saved} of travel`,
    lands: (time: string) => `the flight lands at ${time}`,
    leaveBy: (leave: string, flight: string) =>
      `leave for the airport by ${leave} (flight at ${flight})`,
  },
  email: {
    appName: 'Ogdan',
    resetSubject: 'Reset your Ogdan password',
    resetAsked: 'Someone asked to reset the password for your Ogdan account.',
    resetChoose: (minutes: number) =>
      `Choose a new password here (the link works for ${minutes} minutes):`,
    resetIgnore: "If you didn't ask for this, ignore this email — your password stays the same.",
    resetHeading: 'Reset your password',
    resetLinkWorks: (minutes: number) => `The link works for ${minutes} minutes.`,
    resetButton: 'Choose a new password',
    changedSubject: 'Your Ogdan password was changed',
    changedBody: 'Your Ogdan password was just changed, and every other device was signed out.',
    changedNotYou: (url: string) => `If this wasn't you, reset it again now: ${url}`,
    changedHeading: 'Your password was changed',
    changedNotYouBefore: "If this wasn't you, ",
    changedNotYouLink: 'reset it again now',
  },
};

type Text<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly (infer U)[]
      ? readonly Text<U>[]
      : { [K in keyof T]: Text<T[K]> };

const he: Text<typeof en> = {
  reminders: {
    at: (day: string, time: string) => `${day} ב-${time}`,
    checkInOpens: 'הצ׳ק-אין המקוון נפתח',
    departs: (label: string, when: string) => `${label} · המראה ${when}`,
    leaveForAirport: (time: string) => `לצאת לשדה התעופה עד ${time}`,
    leaveBody: (label: string, time: string) =>
      `${label} ממריאה ב-${time}. מומלץ לצאת שעתיים וחצי לפני.`,
    checkOut: (time: string) => `צ׳ק-אאוט עד ${time}`,
    returnCar: (time: string) => `להחזיר את הרכב עד ${time}`,
    flightSameDay: (flight: string) => `הטיסה ${flight} באותו יום.`,
    flightDeparts: (number: string | null, time: string) =>
      `${number ? `${number} ` : ''}ממריאה ב-${time}`,
    pickUpCar: (time: string) => `איסוף הרכב ב-${time}`,
    startsAt: (title: string, time: string) => `${title} מתחיל ב-${time}`,
    ref: (code: string) => `אסמכתה ${code}`,
    emailFooter: (link: string) => `לטיול: ${link}\n\nאפשר לכבות את המיילים האלה ב"יומן ותזכורות".`,
  },
  plan: {
    weekdays: [
      'בימי ראשון',
      'בימי שני',
      'בימי שלישי',
      'בימי רביעי',
      'בימי חמישי',
      'בימי שישי',
      'בשבתות',
    ],
    closedOn: (weekday: string) => `סגור ${weekday}`,
    closesAt: (time: string) => `נסגר ב-${time}`,
    opensAt: (time: string) => `נפתח ב-${time}`,
    closedAfter: (time: string) => `סגור אחרי ${time}`,
    duration: (h: number, m: number) =>
      h ? (m ? `${h} שע׳ ${m} דק׳` : h === 1 ? 'שעה' : `${h} שע׳`) : `${m} דק׳`,
    modes: { WALK: 'הליכה', TRANSIT: 'בתחבורה ציבורית', DRIVE: 'נסיעה' },
    leg: (duration: string, mode: string, estimated: boolean) =>
      `${estimated ? 'בערך ' : ''}${duration} ${mode}`,
    startsBefore: (prev: string, time: string) =>
      `מתחיל לפני ${prefixed('ש', prev)} נגמר (${time})`,
    tight: (leg: string, prev: string, gap: string) =>
      `${leg} ${prefixed('מ', prev)}, אבל יש ביניהם רק ${gap}`,
    longTravel: (leg: string, prev: string | null) =>
      `${leg}${prev ? ` ${prefixed('מ', prev)}` : ' ממקום הלינה'}`,
    closed: (why: string, from: string, until: string) => `${why} (מתוכנן ${from}–${until})`,
    beforeFree: (reason: string) => `לפני שמתפנים: ${reason}`,
    tooLate: (reason: string) => `מאוחר מדי: ${reason}`,
    clashes: (title: string, from: string, until: string) => `מתנגש עם ${title} (${from}–${until})`,
    noRoom: {
      MORNING: 'לא נשאר לזה זמן בבוקר',
      AFTERNOON: 'לא נשאר לזה זמן אחר הצהריים',
      EVENING: 'לא נשאר לזה זמן בערב',
    },
    runsOver: {
      MORNING: 'נמשך אחרי 12:00',
      AFTERNOON: 'נמשך אחרי 18:00',
      EVENING: 'נמשך אחרי חצות',
    },
    paces: { RELAXED: 'רגוע', BALANCED: 'מאוזן', PACKED: 'עמוס' },
    packed: (stops: number, out: string | null, pace: string) =>
      `${stops} פעילויות${out ? ` ו-${out} בחוץ` : ''}, הרבה לקצב ${pace}`,
    noLunch: 'אין זמן לארוחת צהריים בין 11:30 ל-14:30',
    problems: (n: number) => (n === 1 ? 'בעיית תזמון אחת' : `${n} בעיות תזמון`),
    nothingToOrder: 'אין מה לסדר מחדש: צריך שתי עצירות עם מקום.',
    alreadyGood: 'היום הזה כבר מסודר טוב.',
    fixes: (problems: string, saved: string | null) =>
      `מתקן ${problems}${saved ? ` וחוסך ${saved} בדרכים` : ''}`,
    saves: (saved: string) => `חוסך ${saved} בדרכים`,
    lands: (time: string) => `הטיסה נוחתת ב-${time}`,
    leaveBy: (leave: string, flight: string) =>
      `יוצאים לשדה התעופה עד ${leave} (הטיסה ב-${flight})`,
  },
  email: {
    appName: 'אוגדן',
    resetSubject: 'איפוס הסיסמה לאוגדן',
    resetAsked: 'התקבלה בקשה לאפס את הסיסמה של חשבון אוגדן שלך.',
    resetChoose: (minutes: number) => `בוחרים סיסמה חדשה כאן (הקישור עובד ${minutes} דקות):`,
    resetIgnore: 'אם לא ביקשת את זה, אפשר להתעלם מהמייל, הסיסמה נשארת כמו שהיא.',
    resetHeading: 'איפוס הסיסמה',
    resetLinkWorks: (minutes: number) => `הקישור עובד ${minutes} דקות.`,
    resetButton: 'בחירת סיסמה חדשה',
    changedSubject: 'הסיסמה לאוגדן שונתה',
    changedBody: 'הסיסמה לאוגדן שונתה עכשיו, וכל שאר המכשירים נותקו.',
    changedNotYou: (url: string) => `אם לא שינית אותה, כדאי לאפס אותה שוב עכשיו: ${url}`,
    changedHeading: 'הסיסמה שונתה',
    changedNotYouBefore: 'אם לא שינית אותה, ',
    changedNotYouLink: 'כדאי לאפס אותה שוב עכשיו',
  },
};

export const textFor = (locale: Locale) => (locale === 'he' ? he : en);
