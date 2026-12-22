import { prefixed, type Locale } from './locale.js';

/**
 * Hebrew for the messages the API sends people (GraphQL errors). Keyed by the English message, so
 * the code that throws keeps reading in English; a message missing here stays English.
 */
const EXACT: Record<string, string> = {
  'You must be signed in.': 'צריך להתחבר.',
  'You do not have access to this trip.': 'אין גישה לטיול הזה.',
  'Your role does not allow this action.': 'התפקיד בטיול לא מאפשר את הפעולה הזו.',
  'Trip not found': 'הטיול לא נמצא',
  'Category not found': 'הקטגוריה לא נמצאה',
  'Choose another category for its expenses.': 'צריך לבחור קטגוריה אחרת להוצאות שלה.',
  'Give the category a name.': 'צריך לתת לקטגוריה שם.',
  'This trip already has a category with that name.': 'כבר יש בטיול קטגוריה עם השם הזה.',
  'Expense not found': 'ההוצאה לא נמצאה',
  'Activity not found': 'הפעילות לא נמצאה',
  'Trips can be at most 60 days long.': 'טיול יכול להיות באורך של 60 יום לכל היותר.',
  'That day is not part of this trip.': 'היום הזה לא שייך לטיול.',
  'That activity no longer exists.': 'הפעילות הזו כבר לא קיימת.',
  'Linking Google took too long. Continue with Google again.':
    'הקישור ל-Google לקח יותר מדי זמן. אפשר להמשיך עם Google שוב.',
  'End date must be on or after the start date.': 'תאריך הסיום צריך להיות ביום ההתחלה או אחריו.',
  'Only the uploader or the owner can delete this document.':
    'רק מי שהעלה את המסמך או הבעלים יכולים למחוק אותו.',
  'Only the person who added it or the owner can delete this booking.':
    'רק מי שהוסיף את ההזמנה או הבעלים יכולים למחוק אותה.',
  'Only the payer or the trip owner can change this expense.':
    'רק מי ששילם או הבעלים של הטיול יכולים לשנות את ההוצאה.',
  'Only the payer can switch this expense between shared and personal.':
    'רק מי ששילם יכול להעביר את ההוצאה בין משותפת לאישית.',
  'Only the owner can remove members.': 'רק הבעלים יכולים להסיר משתתפים.',
  'Manage AI assistant tokens from the Nislope app.': 'מנהלים טוקנים של עוזרי AI מתוך Nislope.',
  'This link has expired or was already used.': 'פג תוקף הקישור או שכבר השתמשו בו.',
  'No account found for that email.': 'אין חשבון עם האימייל הזה.',
  'An account with this email already exists.': 'כבר יש חשבון עם האימייל הזה.',
  "Sign in with Google isn't available right now.": 'הכניסה עם Google לא זמינה כרגע.',
  "Google couldn't confirm the sign-in. Please try again.":
    'Google לא אישר את הכניסה. אפשר לנסות שוב.',
  "Password reset isn't available right now. Please try again later.":
    'איפוס סיסמה לא זמין כרגע. אפשר לנסות שוב אחר כך.',
  "We've already sent a reset link to this address. Check your inbox and spam folder, or try again in an hour.":
    'כבר שלחנו קישור איפוס לכתובת הזו. כדאי לבדוק בתיבת הדואר ובספאם, או לנסות שוב בעוד שעה.',
  'This account signs in with Google. Choose Continue with Google, or reset the password to add one.':
    'החשבון הזה נכנס עם Google. בוחרים "המשך עם Google", או מאפסים סיסמה כדי להוסיף אחת.',
  'Your Google account’s email address isn’t verified, so it can’t be used to sign in.':
    'כתובת האימייל של חשבון Google לא אומתה, אז אי אפשר להיכנס איתה.',
  'Enter your password to confirm.': 'מזינים את הסיסמה כדי לאשר.',
  'Voting is closed for this activity.': 'ההצבעה על הפעילות הזו נסגרה.',
  'Use HH:mm for time.': 'שעה בפורמט HH:mm.',
  'Choose a time or a part of the day, not both.': 'בוחרים שעה או חלק מהיום, לא את שניהם.',
  'Title is required.': 'צריך כותרת.',
  'This invite link is invalid or has expired.': 'קישור ההזמנה לא תקין או שפג תוקפו.',
  'The payer must be a trip member.': 'מי ששילם צריך להיות משתתף בטיול.',
  'The budget must be more than zero.': 'התקציב צריך להיות גדול מאפס.',
  'The booking is already on that trip.': 'ההזמנה כבר בטיול הזה.',
  'That token does not exist.': 'הטוקן הזה לא קיים.',
  'That token does not exist or is already revoked.': 'הטוקן הזה לא קיים או שכבר בוטל.',
  'That text is too long — paste just the confirmation email.':
    'הטקסט ארוך מדי. מדביקים רק את אימייל האישור.',
  'That place couldn’t be found. Try searching again.': 'המקום לא נמצא. אפשר לחפש שוב.',
  'That password is not right.': 'הסיסמה לא נכונה.',
  'That day no longer exists.': 'היום הזה כבר לא קיים.',
  'That booking is not part of this trip.': 'ההזמנה הזו לא שייכת לטיול.',
  'That Google account isn’t the one linked to this account.':
    'חשבון Google הזה הוא לא זה שמקושר לחשבון.',
  'That Google account is already linked to another Nislope account.':
    'חשבון Google הזה כבר מקושר לחשבון Nislope אחר.',
  'Settle up this member’s balance before removing them.':
    'צריך לסגור את היתרה של המשתתף לפני ההסרה.',
  'Send either a Google code or an ID token.': 'צריך לשלוח קוד Google או ID token.',
  'Please continue with Google again to confirm.': 'צריך להמשיך עם Google שוב כדי לאשר.',
  'Place search isn’t set up on this server.': 'חיפוש מקומות לא מוגדר בשרת הזה.',
  'At least 5 minutes.': 'לפחות 5 דקות.',
  'At most 16 hours.': 'עד 16 שעות.',
  'Only plans on the itinerary can be changed.': 'אפשר לשנות רק תוכניות שנמצאות במסלול.',
  'Only plans on the itinerary can be joined.': 'אפשר להצטרף רק לתוכניות שנמצאות במסלול.',
  'That plan can no longer be brought back.': 'אי אפשר להחזיר את התוכנית הזו יותר.',
  'Links must be a web address, like https://example.com.':
    'קישור צריך להיות כתובת אתר, למשל https://example.com.',
  'Only scheduled activities can be moved.': 'אפשר להזיז רק פעילויות שיש להן יום.',
  'Only open proposals can be declined.': 'אפשר לדחות רק הצעות פתוחות.',
  'Invites can grant Editor or Viewer access.': 'הזמנה יכולה לתת גישת עורך או צופה.',
  'Everyone in the split must be a trip member.': 'כל מי שבחלוקה צריך להיות משתתף בטיול.',
  'Enter the budget as a number, like 1500.': 'מזינים את התקציב כמספר, למשל 1500.',
  'Email or password is incorrect.': 'האימייל או הסיסמה לא נכונים.',
  'Each trip has a single owner.': 'לכל טיול יש בעלים אחד.',
  'Drivers must be members of this trip.': 'הנהגים צריכים להיות משתתפים בטיול.',
  'Description is required.': 'צריך תיאור.',
  'Currency must be a 3-letter code.': 'המטבע צריך להיות קוד של 3 אותיות.',
  'Cost must be a number with up to 2 decimals.':
    'העלות צריכה להיות מספר עם עד 2 ספרות אחרי הנקודה.',
  'Choose who the expense is split between.': 'בוחרים בין מי מתחלקת ההוצאה.',
  'Choose who paid.': 'בוחרים מי שילם.',
  'Attachments must belong to this trip.': 'הקבצים צריכים להיות שייכים לטיול הזה.',
  "You can't change your own role.": 'אי אפשר לשנות את התפקיד של עצמך.',
  "The owner can't leave the trip.": 'הבעלים לא יכולים לעזוב את הטיול.',
  "The Demo account's name can't be changed.": 'אי אפשר לשנות את השם של חשבון ההדגמה.',
  "The Demo account can't use Google sign-in.": 'חשבון ההדגמה לא יכול להיכנס עם Google.',
  "The Demo account can't be deleted.": 'אי אפשר למחוק את חשבון ההדגמה.',
  "A recorded payment can't be personal.": 'תשלום שנרשם לא יכול להיות אישי.',
  "A recorded payment can't be left out of the budget.": 'אי אפשר להוציא תשלום שנרשם מהתקציב.',
  "A recorded payment can't be edited. Delete it and record it again.":
    'אי אפשר לערוך תשלום שנרשם. מוחקים ורושמים שוב.',
  "A personal expense can't be left out of the budget.": 'אי אפשר להוציא הוצאה אישית מהתקציב.',
  // Uploads and the trip assistant (JSON and event-stream replies).
  'Trip not found.': 'הטיול לא נמצא.',
  'You can’t add documents to this trip.': 'אי אפשר להוסיף מסמכים לטיול הזה.',
  'Choose a file to upload.': 'בוחרים קובץ להעלאה.',
  'Only PDF, email (.eml or Outlook .msg), PNG and JPG files are supported.':
    'אפשר להעלות רק PDF, אימייל (‎.eml או ‎.msg של Outlook), PNG ו-JPG.',
  'Files can be up to 15 MB.': 'קבצים יכולים להיות עד 15MB.',
  'The assistant is not set up on this server.': 'העוזר לא מוגדר בשרת הזה.',
  'Ask a question (up to 2,000 characters).': 'כותבים שאלה (עד 2,000 תווים).',
  'You’ve reached today’s assistant limit. It resets at midnight UTC.':
    'השאלות לעוזר להיום נגמרו. הן מתחדשות בחצות UTC.',
  'The assistant ran into a problem. Please try again.': 'העוזר נתקל בבעיה. אפשר לנסות שוב.',
  'Unknown action.': 'פעולה לא מוכרת.',
  'Invalid details.': 'הפרטים לא תקינים.',
  'Reading the trip…': 'קורא את הטיול…',
  'Searching the trip…': 'מחפש בטיול…',
  'Looking at the trip…': 'מסתכל על הטיול…',
  'Checking the itinerary…': 'בודק את המסלול…',
  'Checking bookings…': 'בודק הזמנות…',
  'Opening the booking…': 'פותח את ההזמנה…',
  'Checking proposals…': 'בודק הצעות…',
  'Checking expenses…': 'בודק הוצאות…',
};

/** Messages with a value in them. */
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [
    /^(Booking|Day|User|Document) not found$/,
    (what) =>
      ({ Booking: 'ההזמנה לא נמצאה', Day: 'היום לא נמצא', User: 'המשתמש לא נמצא' })[what] ??
      'המסמך לא נמצא',
  ],
  [
    /^A category name can be up to (\d+) characters\.$/,
    (n) => `שם של קטגוריה יכול להיות עד ${n} תווים.`,
  ],
  [
    /^A trip can have up to (\d+) categories of its own\.$/,
    (n) => `לטיול יכולות להיות עד ${n} קטגוריות משלו.`,
  ],
  [
    /^You can have up to (\d+) tokens\. Revoke one first\.$/,
    (n) => `אפשר עד ${n} טוקנים. צריך לבטל אחד קודם.`,
  ],
  [
    /^There's no published rate for ([A-Z]{3})\. Enter the exchange rate yourself\.$/,
    (cur) => `אין שער מפורסם ל-${cur}. מזינים את שער ההמרה ידנית.`,
  ],
  [
    /^Settle up in (.+) before deleting your account\.$/,
    (trip) => `צריך לסגור את היתרות ${prefixed('ב', trip)} לפני מחיקת החשבון.`,
  ],
  [
    /^Couldn't look up the ([A-Z]{3}) → ([A-Z]{3}) rate\. Enter it yourself\.$/,
    (a, b) => `לא הצלחנו למצוא את השער ${a} ← ${b}. מזינים אותו ידנית.`,
  ],
  [/^"(.+)" is not a valid date\/time\.$/, (v) => `"${v}" הוא לא תאריך/שעה תקינים.`],
];

/** A person-facing API message in the request's language. */
export function translateError(message: string, locale: Locale): string {
  if (locale === 'en') return message;
  const exact = EXACT[message];
  if (exact) return exact;
  for (const [re, to] of PATTERNS) {
    const m = re.exec(message);
    if (m) return to(...m.slice(1));
  }
  return message;
}
