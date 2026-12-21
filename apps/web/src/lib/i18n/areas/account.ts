import type { Translation } from '../translation';

/** Delete account (web page and app screen) and the app's Share to Nislope screen. */
const en = {
  title: 'Delete your account',
  whatHappens: [
    'Your name, email and password are erased, any linked Google account is unlinked, and you are signed out everywhere.',
    'Trips where you are the only member are deleted, with their files.',
    'In trips you share, you leave: ownership passes to the next member, your personal expenses are deleted, and what you shared stays for the group as “Deleted user”.',
    'Settle any open balance first.',
  ],
  googleDidntFinish: 'Google sign-in did not finish.',
  deletedTitle: 'Your account was deleted',
  deletedBody: 'Thanks for trying Nislope. You can create a new account any time.',
  goToSignIn: 'Go to sign in',
  signedOutBody:
    'Sign in to the account you want to delete. You can also delete it in the Nislope app: Your trips → Delete account.',
  signInToDelete: 'Sign in to delete your account',
  privacy: 'Privacy policy',
  signedInBefore: "You're signed in as ",
  signedInAfter: ". This can't be undone.",
  googleBody: "Your account signs in with Google. Continue with Google to confirm it's you.",
  continueGoogle: 'Continue with Google to delete',
  googleUnavailable:
    "Google sign-in isn't available right now, so the account can't be confirmed. Please try again later.",
  keep: 'Keep my account',
  password: 'Password',
  deleteMine: 'Delete my account',
  confirmTitle: 'Delete your account?',
  confirmBody: "Your account is erased and you are signed out everywhere. This can't be undone.",
  deleting: 'Deleting…',
  deleteAccount: 'Delete account',
  /** Phone app only (keep the English as the app shows it). */
  app: {
    whatHappens: [
      'Your name, email and password are erased, and you are signed out everywhere.',
      'Trips where you are the only member are deleted, with their files.',
      'In trips you share, you leave: ownership passes to the next member, your personal expenses are deleted, and what you shared stays for the group as “Deleted user”.',
      'Settle any open balance first.',
    ],
    deleted: 'Your account was deleted.',
    back: 'Back to your trips',
    yourTrips: 'Your trips',
    unreachable: "Couldn't reach Nislope. Check your connection and try again.",
    googleNow: 'Google sign-in isn’t available right now, so your account can’t be confirmed here.',
    googleVersion:
      'Google sign-in isn’t available in this version of the app, so your account can’t be confirmed here.',
    onWeb: 'Delete it on the web instead',
  },
  share: {
    cancel: 'Cancel',
    title: 'Add to a trip',
    nothing:
      'Nothing came through to add. Share a confirmation email, PDF or screenshot to Nislope.',
    shared: 'SHARED WITH NISLOPE',
    which: 'Which trip is it for?',
    noTrips:
      "You don't have a trip you can add bookings to yet. Plan one on Nislope for the web, then share again.",
  },
};

const he: Translation<typeof en> = {
  title: 'מחיקת החשבון',
  whatHappens: [
    'השם, האימייל והסיסמה נמחקים, חשבון Google מקושר מנותק, והחשבון מתנתק בכל המכשירים.',
    'טיולים שאין בהם משתתפים אחרים נמחקים, יחד עם הקבצים שלהם.',
    'בטיולים משותפים, החשבון יוצא מהטיול: הבעלות עוברת למשתתף הבא, ההוצאות האישיות נמחקות, ומה ששותף נשאר לקבוצה בשם “משתמש שנמחק”.',
    'צריך לסגור קודם כל יתרה פתוחה.',
  ],
  googleDidntFinish: 'הכניסה עם Google לא הסתיימה.',
  deletedTitle: 'החשבון נמחק',
  deletedBody: 'תודה שניסית את Nislope. אפשר ליצור חשבון חדש בכל זמן.',
  goToSignIn: 'למסך הכניסה',
  signedOutBody:
    'נכנסים לחשבון שרוצים למחוק. אפשר גם למחוק אותו באפליקציית Nislope: הטיולים שלי ← מחיקת החשבון.',
  signInToDelete: 'כניסה כדי למחוק את החשבון',
  privacy: 'מדיניות הפרטיות',
  signedInBefore: 'החשבון המחובר: ',
  signedInAfter: '. אי אפשר לבטל.',
  googleBody: 'החשבון נכנס עם Google. ממשיכים עם Google כדי לאשר שזה אני.',
  continueGoogle: 'המשך עם Google למחיקה',
  googleUnavailable:
    'הכניסה עם Google לא זמינה כרגע, אז אי אפשר לאשר את החשבון. אפשר לנסות שוב אחר כך.',
  keep: 'השארת החשבון',
  password: 'סיסמה',
  deleteMine: 'מחיקת החשבון שלי',
  confirmTitle: 'למחוק את החשבון?',
  confirmBody: 'החשבון נמחק ומתנתק בכל המכשירים. אי אפשר לבטל.',
  deleting: 'מוחקים…',
  deleteAccount: 'מחיקת החשבון',
  app: {
    whatHappens: [
      'השם, האימייל והסיסמה נמחקים, והחשבון מתנתק בכל המכשירים.',
      'טיולים שאין בהם משתתפים אחרים נמחקים, יחד עם הקבצים שלהם.',
      'בטיולים משותפים, החשבון יוצא מהטיול: הבעלות עוברת למשתתף הבא, ההוצאות האישיות נמחקות, ומה ששותף נשאר לקבוצה בשם “משתמש שנמחק”.',
      'צריך לסגור קודם כל יתרה פתוחה.',
    ],
    deleted: 'החשבון נמחק.',
    back: 'חזרה לטיולים שלי',
    yourTrips: 'הטיולים שלי',
    unreachable: 'אין חיבור ל-Nislope. כדאי לבדוק את החיבור ולנסות שוב.',
    googleNow: 'הכניסה עם Google לא זמינה כרגע, אז אי אפשר לאשר כאן את החשבון.',
    googleVersion:
      'הכניסה עם Google לא זמינה בגרסה הזו של האפליקציה, אז אי אפשר לאשר כאן את החשבון.',
    onWeb: 'למחוק באתר במקום',
  },
  share: {
    cancel: 'ביטול',
    title: 'הוספה לטיול',
    nothing: 'לא הגיע שום דבר להוספה. אפשר לשתף ל-Nislope אימייל אישור, PDF או צילום מסך.',
    shared: 'שותף עם NISLOPE',
    which: 'לאיזה טיול זה?',
    noTrips: 'עדיין אין טיול שאפשר להוסיף אליו הזמנות. מתכננים טיול ב-Nislope באתר ואז משתפים שוב.',
  },
};

export default { en, he };
