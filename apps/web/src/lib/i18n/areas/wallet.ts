import type { Translation } from '../translation';

/**
 * Google Wallet payments on the phone app (Android only, rules §2 · Expenses · To review, the
 * offer, App settings · Payments, the confirmation notifications). Keep the English identical to
 * what the Maestro smoke flow matches.
 */
const en = {
  filing: { personal: 'Personal', shared: 'Shared' },
  actions: {
    shared: 'Shared',
    personal: 'Personal',
    dismiss: 'Not a trip expense',
    skip: 'Skip',
    addAnyway: 'Add anyway',
    undo: 'Undo',
    change: 'Change',
    restore: 'Undo',
  },
  /** "€23.40 at Café Roma" */
  paidAt: (amount: string, where: string) => `${amount} at ${where}`,

  // Notifications
  channelConfirm: 'Payments to confirm',
  channelReview: 'Payments to review',
  couldNotAddTitle: (paid: string) => `Couldn’t add ${paid}`,
  couldNotAddBody: 'It’s waiting in To review on the trip’s Mine tab.',
  addedTitle: (paid: string, as: string) => `Added ${paid} as ${as}`,
  addedBody: 'Not right? Undo it, or Change it.',
  duplicateTitle: 'Looks like you already added this',
  duplicateBody: (paid: string, day: string) => `${paid} on ${day}. Skip it, or add it anyway?`,
  lastTimeHere: (as: string) => `Last time here: ${as}`,
  question: (labels: string[]) => `${labels.slice(0, -1).join(', ')}, or ${labels.at(-1)}?`,
  chooseInReview: (choice: 'trip' | 'currency') =>
    choice === 'trip' ? 'Choose the trip in To review.' : 'Choose the currency in To review.',
  removedTitle: (paid: string) => `Removed ${paid}`,
  removedBody: 'Not a trip expense. Undo puts it back in To review.',
  didNotUndoTitle: (paid: string) => `Didn’t undo ${paid}`,
  didNotUndoBody: 'It was changed, so it wasn’t undone. Check the trip’s Mine tab.',
  couldNotUndoTitle: (paid: string) => `Couldn’t undo ${paid}`,
  couldNotUndoBody:
    'It may have been deleted already, or there’s no connection. Check the trip’s Mine tab.',
  reminder: (count: number, trip: string | null, days: number) => {
    const from = `from ${trip || 'your trip'}`;
    return count === 1
      ? `1 payment ${from} is waiting in To review. It’s deleted from this phone ${days} days after the trip.`
      : `${count} payments ${from} are waiting in To review. They’re deleted from this phone ${days} days after the trip.`;
  },

  // Filing errors
  chooseCurrencyFirst: 'Choose the currency before adding this payment.',
  chooseTripFirst: 'Choose the trip first.',
  tripGone: 'The trip is not there any more.',
  notConfirmed: 'The expense was not confirmed.',

  // To review
  toReview: 'To review',
  toReviewLine: 'From Google Wallet on this phone. Only you see these.',
  addAll: 'Add all as suggested',
  settings: 'Settings',
  paymentSettings: 'Payment settings',
  readFailed: "We couldn't read the payments captured on this phone.",
  unreadable: "A payment we couldn't read",
  suggestedPersonal: 'Suggested: Personal',
  suggested: 'Suggested',
  fillInLine: 'Fill in the amount and where you paid.',
  overlapWith: (trips: string) => `Paid on a day this trip shares with ${trips}. Which trip?`,
  overlap: 'Paid on a day your trips overlap. Which trip?',
  whichCurrencyLine: 'Which currency? The symbol fits more than one.',
  skipLabel: (what: string) => `Skip ${what}`,
  chooseCurrency: 'Choose currency',
  chooseTrip: 'Choose trip',
  fillIn: 'Fill in',
  opensAddExpense: (row: string) => `${row}. Opens Add expense`,
  showMore: (n: number) => `Show ${n} more`,
  whichCurrency: 'Which currency?',
  whichTrip: 'Which trip?',
  /** `who` is null when I paid it. */
  matches: (what: string, money: string, who: string | null) =>
    `Matches “${what}”, ${money}, paid by ${who ?? 'you'}, on this day.`,
  unreadableName: "the payment we couldn't read",
  today: (time: string) => `Today, ${time}`,
  yesterday: (time: string) => `Yesterday, ${time}`,
  added: (what: string, as: string) => `Added ${what} as ${as}.`,
  view: 'View',
  addFailed: (what: string) => `Couldn't add ${what}. It stays in To review; try again.`,
  removed: (what: string) => `Removed ${what}.`,
  undoGone: (what: string) => `Couldn't undo: ${what} was already removed.`,
  addAllFailed: "Couldn't add the payments. They stay in To review; try again.",
  addedAll: (n: number, failures: number) =>
    `Added ${n === 1 ? '1 payment' : `${n} payments`} as suggested.` +
    (failures > 0 ? ` Couldn't add ${failures}: they stay in To review; try again.` : ''),
  putBack: (n: number) => `Put ${n === 1 ? '1 payment' : `${n} payments`} back in To review.`,
  changedSince: (n: number) => `${n} changed since, so it stays.`,
  undoFailed: (n: number) => `Couldn't undo ${n}; check My expenses.`,
  movedTo: (trip: string) => `Moved to To review on ${trip}.`,
  changeFailed: "Couldn't change that payment. Try again.",

  // The offer on Expenses
  offerGroupTitle: 'Add Google Wallet payments automatically',
  offerGroupLine: 'They wait in To review on Mine. Only you see them.',
  offerMineTitle: 'Add Google Wallet payments here automatically',
  offerMineLine: 'Each one waits here for one tap. Only you see them.',
  accessOffTitle: "Google Wallet payments aren't being added",
  accessOffLine: 'Notification access is off for Nislope.',
  allowAccess: 'Allow access',
  turnOn: 'Turn on',
  notNow: 'Not now',

  // App settings · Payments and the disclosure
  settingsSubtitle: 'Your payments, your name, your currency, your language and your account.',
  paymentsTitle: 'Payments',
  paymentsLine: 'On this phone only. Changes apply straight away.',
  captureTitle: 'Add payments from Google Wallet',
  disclosure:
    "Nislope reads only Google Wallet's payment notifications, keeps them on this phone, and sends nothing until you file one.",
  disclosureNext:
    'Next, Android asks you to let Nislope read notifications. You can turn this off in Settings at any time.',
  continue: 'Continue',
  saveFailed: "Couldn't change this on the phone. Please try again.",
  settingsReadFailed: "We couldn't read this phone's payment settings.",
  checking: 'Checking this phone…',
  accessMissing:
    'Notification access is missing, so nothing is captured. Turn this on to allow it.',
  captureOn: 'Payments you make during a trip wait in To review on its Mine tab.',
  captureOff: 'Captures the payments you make with Google Wallet during a trip.',
  autoTitle: 'Add payments without asking',
  autoDisabled: 'Turn on Add payments from Google Wallet first.',
  autoOn:
    'Payments are added straight away as Personal, or as Shared where you chose Shared before, with Undo. Unclear ones wait in To review.',
  autoOff:
    'Adds each payment without asking: as Personal, or as Shared where you chose Shared before. You can undo or change it.',

  // Developer card (development builds only)
  developerTitle: 'Developer',
  developerLine: 'Only in development builds.',
  simulate: 'Simulate a payment',
  simulateOff: 'Add payments from Google Wallet is off, so nothing was captured.',
  simulateNoTrip: 'No trip is on today, so nothing was captured.',
  simulateOverlap:
    "Captured a payment on a day your trips overlap. It's in To review on each of them.",
  simulateAdded: (paid: string) => `Added ${paid}. It's on the trip's Mine tab.`,
  simulateCaptured: (paid: string) => `Captured ${paid}. It's in To review on the trip's Mine tab.`,
  simulateFailed: "Couldn't capture the payment on this phone.",

  // The form opened from a payment
  formSavedFailed: 'Expense added. It still shows in To review: choose Not a trip expense there.',
  formReadFailed: "We couldn't read this payment on the phone.",
  formGone: 'This payment was already added or dismissed, so it’s not in To review.',
  addExpense: 'Add expense',
};

const he: Translation<typeof en> = {
  filing: { personal: 'אישית', shared: 'משותפת' },
  actions: {
    shared: 'משותפת',
    personal: 'אישית',
    dismiss: 'לא הוצאה של הטיול',
    skip: 'דילוג',
    addAnyway: 'להוסיף בכל זאת',
    undo: 'ביטול',
    change: 'שינוי',
    restore: 'ביטול',
  },
  paidAt: (amount: string, where: string) => `${amount} ב-${where}`,

  channelConfirm: 'תשלומים לאישור',
  channelReview: 'תשלומים לבדיקה',
  couldNotAddTitle: (paid: string) => `לא הצלחנו להוסיף ${paid}`,
  couldNotAddBody: 'התשלום ממתין ב„לבדיקה” בלשונית „שלי” של הטיול.',
  addedTitle: (paid: string, as: string) => `נוסף ${paid} כהוצאה ${as}`,
  addedBody: 'לא נכון? אפשר לבטל או לשנות.',
  duplicateTitle: 'נראה שההוצאה הזו כבר נוספה',
  duplicateBody: (paid: string, day: string) => `${paid} ב-${day}. לדלג או להוסיף בכל זאת?`,
  lastTimeHere: (as: string) => `בפעם הקודמת כאן: ${as}`,
  question: (labels: string[]) => `${labels.slice(0, -1).join(', ')} או ${labels.at(-1)}?`,
  chooseInReview: (choice: 'trip' | 'currency') =>
    choice === 'trip' ? 'צריך לבחור טיול ב„לבדיקה”.' : 'צריך לבחור מטבע ב„לבדיקה”.',
  removedTitle: (paid: string) => `הוסר ${paid}`,
  removedBody: 'לא הוצאה של הטיול. „ביטול” מחזיר את התשלום ל„לבדיקה”.',
  didNotUndoTitle: (paid: string) => `לא בוטל: ${paid}`,
  didNotUndoBody: 'ההוצאה השתנתה, ולכן לא בוטלה. כדאי לבדוק בלשונית „שלי” של הטיול.',
  couldNotUndoTitle: (paid: string) => `לא הצלחנו לבטל: ${paid}`,
  couldNotUndoBody: 'אולי ההוצאה כבר נמחקה, או שאין חיבור. כדאי לבדוק בלשונית „שלי” של הטיול.',
  reminder: (count: number, trip: string | null, days: number) => {
    const from = trip ? `מ-${trip}` : 'מהטיול';
    return count === 1
      ? `תשלום אחד ${from} ממתין ב„לבדיקה”. הוא יימחק מהטלפון ${days} ימים אחרי הטיול.`
      : `${count} תשלומים ${from} ממתינים ב„לבדיקה”. הם יימחקו מהטלפון ${days} ימים אחרי הטיול.`;
  },

  chooseCurrencyFirst: 'צריך לבחור מטבע לפני שמוסיפים את התשלום.',
  chooseTripFirst: 'צריך לבחור טיול קודם.',
  tripGone: 'הטיול כבר לא קיים.',
  notConfirmed: 'ההוצאה לא אושרה.',

  toReview: 'לבדיקה',
  toReviewLine: 'מ-Google Wallet בטלפון הזה. רק לך הם מוצגים.',
  addAll: 'להוסיף הכול לפי ההצעה',
  settings: 'הגדרות',
  paymentSettings: 'הגדרות תשלומים',
  readFailed: 'לא הצלחנו לקרוא את התשלומים שנקלטו בטלפון הזה.',
  unreadable: 'תשלום שלא הצלחנו לקרוא',
  suggestedPersonal: 'הצעה: אישית',
  suggested: 'הצעה',
  fillInLine: 'צריך למלא את הסכום ואת מקום התשלום.',
  overlapWith: (trips: string) => `שולם ביום שהטיול הזה חולק עם ${trips}. לאיזה טיול?`,
  overlap: 'שולם ביום שבו יש כמה טיולים. לאיזה טיול?',
  whichCurrencyLine: 'באיזה מטבע? הסימן מתאים ליותר ממטבע אחד.',
  skipLabel: (what: string) => `דילוג על ${what}`,
  chooseCurrency: 'בחירת מטבע',
  chooseTrip: 'בחירת טיול',
  fillIn: 'מילוי',
  opensAddExpense: (row: string) => `${row}. פותח את הוספת ההוצאה`,
  showMore: (n: number) => `עוד ${n}`,
  whichCurrency: 'באיזה מטבע?',
  whichTrip: 'לאיזה טיול?',
  matches: (what: string, money: string, who: string | null) =>
    `תואם ל„${what}”, ${money}, ${who ? `שולם על ידי ${who}` : 'תשלום שלי'}, באותו יום.`,
  unreadableName: 'התשלום שלא הצלחנו לקרוא',
  today: (time: string) => `היום, ${time}`,
  yesterday: (time: string) => `אתמול, ${time}`,
  added: (what: string, as: string) => `${what} נוספה כהוצאה ${as}.`,
  view: 'הצגה',
  addFailed: (what: string) =>
    `לא הצלחנו להוסיף את ${what}. התשלום נשאר ב„לבדיקה”; אפשר לנסות שוב.`,
  removed: (what: string) => `${what} הוסר.`,
  undoGone: (what: string) => `לא הצלחנו לבטל: ${what} כבר הוסר.`,
  addAllFailed: 'לא הצלחנו להוסיף את התשלומים. הם נשארים ב„לבדיקה”; אפשר לנסות שוב.',
  addedAll: (n: number, failures: number) =>
    `${n === 1 ? 'תשלום אחד נוסף' : `${n} תשלומים נוספו`} לפי ההצעה.` +
    (failures > 0 ? ` ${failures} לא נוספו ונשארים ב„לבדיקה”; אפשר לנסות שוב.` : ''),
  putBack: (n: number) => (n === 1 ? 'תשלום אחד חזר ל„לבדיקה”.' : `${n} תשלומים חזרו ל„לבדיקה”.`),
  changedSince: (n: number) => `${n} השתנו מאז, ולכן נשארים.`,
  undoFailed: (n: number) => `לא הצלחנו לבטל ${n}; כדאי לבדוק ב„ההוצאות שלי”.`,
  movedTo: (trip: string) => `הועבר ל„לבדיקה” ב-${trip}.`,
  changeFailed: 'לא הצלחנו לשנות את התשלום. אפשר לנסות שוב.',

  offerGroupTitle: 'הוספה אוטומטית של תשלומי Google Wallet',
  offerGroupLine: 'הם ממתינים ב„לבדיקה” בלשונית „שלי”. רק לך הם מוצגים.',
  offerMineTitle: 'הוספה אוטומטית של תשלומי Google Wallet לכאן',
  offerMineLine: 'כל תשלום ממתין כאן להקשה אחת. רק לך הם מוצגים.',
  accessOffTitle: 'תשלומי Google Wallet לא נוספים',
  accessOffLine: 'הגישה להתראות כבויה עבור Nislope.',
  allowAccess: 'מתן גישה',
  turnOn: 'הפעלה',
  notNow: 'לא עכשיו',

  settingsSubtitle: 'התשלומים, השם, המטבע, השפה והחשבון שלך.',
  paymentsTitle: 'תשלומים',
  paymentsLine: 'בטלפון הזה בלבד. השינויים חלים מיד.',
  captureTitle: 'הוספת תשלומים מ-Google Wallet',
  disclosure:
    'Nislope קוראת רק את התראות התשלום של Google Wallet, שומרת אותן בטלפון הזה ולא שולחת דבר עד שמוסיפים תשלום.',
  disclosureNext:
    'בשלב הבא Android תבקש לאשר ל-Nislope לקרוא התראות. אפשר לכבות את זה בהגדרות בכל עת.',
  continue: 'המשך',
  saveFailed: 'לא הצלחנו לשנות את זה בטלפון. אפשר לנסות שוב.',
  settingsReadFailed: 'לא הצלחנו לקרוא את הגדרות התשלומים בטלפון הזה.',
  checking: 'בודקים את הטלפון…',
  accessMissing: 'אין גישה להתראות, ולכן שום דבר לא נקלט. אפשר להפעיל כדי לאשר.',
  captureOn: 'תשלומים במהלך טיול ממתינים ב„לבדיקה” בלשונית „שלי” שלו.',
  captureOff: 'קולטת את התשלומים ב-Google Wallet במהלך טיול.',
  autoTitle: 'הוספת תשלומים בלי לשאול',
  autoDisabled: 'צריך להפעיל קודם את „הוספת תשלומים מ-Google Wallet”.',
  autoOn:
    'תשלומים נוספים מיד כאישיים, או כמשותפים במקומות שבהם בחרת „משותפת” בעבר, עם אפשרות ביטול. תשלומים לא ברורים ממתינים ב„לבדיקה”.',
  autoOff:
    'מוסיפה כל תשלום בלי לשאול: כאישי, או כמשותף במקומות שבהם בחרת „משותפת” בעבר. אפשר לבטל או לשנות.',

  developerTitle: 'מפתחים',
  developerLine: 'רק בגרסאות פיתוח.',
  simulate: 'הדמיית תשלום',
  simulateOff: '„הוספת תשלומים מ-Google Wallet” כבויה, ולכן שום דבר לא נקלט.',
  simulateNoTrip: 'אין טיול פעיל היום, ולכן שום דבר לא נקלט.',
  simulateOverlap: 'נקלט תשלום ביום שבו יש כמה טיולים. הוא ממתין ב„לבדיקה” בכל אחד מהם.',
  simulateAdded: (paid: string) => `נוסף ${paid}. הוא בלשונית „שלי” של הטיול.`,
  simulateCaptured: (paid: string) => `נקלט ${paid}. הוא ממתין ב„לבדיקה” בלשונית „שלי” של הטיול.`,
  simulateFailed: 'לא הצלחנו לקלוט את התשלום בטלפון הזה.',

  formSavedFailed: 'ההוצאה נוספה. היא עדיין מופיעה ב„לבדיקה”: אפשר לבחור שם „לא הוצאה של הטיול”.',
  formReadFailed: 'לא הצלחנו לקרוא את התשלום הזה בטלפון.',
  formGone: 'התשלום הזה כבר נוסף או הוסר, ולכן הוא לא ב„לבדיקה”.',
  addExpense: 'הוספת הוצאה',
};

export default { en, he };
