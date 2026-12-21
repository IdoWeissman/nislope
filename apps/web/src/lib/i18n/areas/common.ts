import type { Translation } from '../translation';
import { plural } from '../plural';

/** Words many screens share: buttons, states and dialogs. */
const en = {
  appName: 'Nislope',
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  saving: 'Saving…',
  tryAgain: 'Try again',
  somethingWrong: 'Something went wrong. Please try again.',
  loading: 'Loading…',
  back: 'Back',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  continueWithGoogle: 'Continue with Google',
  logoHome: 'Nislope — my trips',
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
};

const he: Translation<typeof en> = {
  appName: 'Nislope',
  close: 'סגירה',
  cancel: 'ביטול',
  save: 'שמירה',
  saving: 'שומרים…',
  tryAgain: 'לנסות שוב',
  somethingWrong: 'משהו השתבש. אפשר לנסות שוב.',
  loading: 'טוענים…',
  back: 'חזרה',
  showPassword: 'הצגת הסיסמה',
  hidePassword: 'הסתרת הסיסמה',
  continueWithGoogle: 'המשך עם Google',
  logoHome: 'Nislope — הטיולים שלי',
  or: 'או',
  list: (items: string[]) =>
    items.length <= 1
      ? (items[0] ?? '')
      : `${items.slice(0, -1).join(', ')} ו${items[items.length - 1]}`,
  either: (items: string[]) => items.join(' או '),
  people: (n: number) => (n === 1 ? 'אדם אחד' : `${n} אנשים`),
  days: (n: number) => plural('he', n, { one: 'יום אחד', two: 'יומיים', other: `${n} ימים` }),
  nights: (n: number) =>
    plural('he', n, { one: 'לילה אחד', two: 'שני לילות', other: `${n} לילות` }),
};

export default { en, he };
