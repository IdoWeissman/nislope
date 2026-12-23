import { prefixed } from '../hebrew';
import type { Translation } from '../translation';
import { plural } from '../plural';

/** Words many screens share: buttons, states and dialogs. */
const en = {
  appName: 'Ogdan',
  /** Beside the logo on the signed-out screens. "Ogdan" is Hebrew for binder. */
  tagline: 'Your trip binder',
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  saving: 'Saving…',
  /** Asked before closing a form someone typed in. */
  discardAsk: 'Discard what you typed?',
  keepEditing: 'Keep editing',
  discard: 'Discard',
  tryAgain: 'Try again',
  somethingWrong: 'Something went wrong. Please try again.',
  unreachable: "Couldn't reach Ogdan. Check your connection and try again.",
  cameraNeeded: 'Ogdan needs the camera to take a photo. You can allow it in Settings.',
  confirmationCode: (spelled: string) => `Confirmation code ${spelled}`,
  loading: 'Loading…',
  back: 'Back',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  continueWithGoogle: 'Continue with Google',
  logoHome: 'Ogdan — my trips',
  or: 'or',
  /** Joins names: "Ana, Ben and Dana". */
  list: (items: string[]) =>
    items.length <= 1
      ? (items[0] ?? '')
      : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`,
  /** Joins choices: "password or Google". */
  either: (items: string[]) => items.join(' or '),
  people: (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`,
  days: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
  nights: (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`,
  /** Place fields: a destination (PlaceField) and an activity's place (PlaceSearchField). */
  place: {
    suggestions: (label: string) => `${label} suggestions`,
    suggestFailed: "Suggestions aren't available right now — type the place.",
    searching: 'Searching…',
    noMatches: 'No matches — any place works, just type it.',
    searchFailed: "Place search isn't available right now — just type a title.",
    searchingPlaces: 'Searching places…',
    noPlaces: 'No places found — that’s fine, keep it as a title.',
    remove: (name: string) => `Remove place ${name}`,
    hint: 'Type a place to find it on the map, or any title.',
  },
};

const he: Translation<typeof en> = {
  appName: 'אוגדן',
  tagline: 'כל הטיול במקום אחד',
  close: 'סגירה',
  cancel: 'ביטול',
  save: 'שמירה',
  saving: 'שומרים…',
  discardAsk: 'לוותר על מה שהוקלד?',
  keepEditing: 'המשך עריכה',
  discard: 'לוותר',
  tryAgain: 'לנסות שוב',
  somethingWrong: 'משהו השתבש. אפשר לנסות שוב.',
  unreachable: 'אין חיבור לאוגדן. כדאי לבדוק את החיבור ולנסות שוב.',
  cameraNeeded: 'אוגדן צריך גישה למצלמה כדי לצלם. אפשר לאשר אותה בהגדרות.',
  confirmationCode: (spelled: string) => `קוד אישור ${spelled}`,
  loading: 'טוענים…',
  back: 'חזרה',
  showPassword: 'הצגת הסיסמה',
  hidePassword: 'הסתרת הסיסמה',
  continueWithGoogle: 'המשך עם Google',
  logoHome: 'אוגדן — הטיולים שלי',
  or: 'או',
  list: (items: string[]) =>
    items.length <= 1
      ? (items[0] ?? '')
      : `${items.slice(0, -1).join(', ')} ${prefixed('ו', items[items.length - 1])}`,
  either: (items: string[]) => items.join(' או '),
  people: (n: number) => (n === 1 ? 'אדם אחד' : `${n} אנשים`),
  days: (n: number) => plural('he', n, { one: 'יום אחד', two: 'יומיים', other: `${n} ימים` }),
  nights: (n: number) =>
    plural('he', n, { one: 'לילה אחד', two: 'שני לילות', other: `${n} לילות` }),
  place: {
    suggestions: (label: string) => `הצעות ל${label}`,
    suggestFailed: 'אין הצעות כרגע, אפשר פשוט להקליד את המקום.',
    searching: 'מחפשים…',
    noMatches: 'אין התאמות, כל מקום מתאים, פשוט מקלידים.',
    searchFailed: 'חיפוש המקומות לא זמין כרגע, אפשר פשוט להקליד כותרת.',
    searchingPlaces: 'מחפשים מקומות…',
    noPlaces: 'לא נמצאו מקומות, זה בסדר, אפשר להשאיר ככותרת.',
    remove: (name: string) => `הסרת המקום ${name}`,
    hint: 'מקלידים מקום כדי למצוא אותו במפה, או כל כותרת.',
  },
};

export default { en, he };
