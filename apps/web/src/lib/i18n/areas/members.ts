import { prefixed } from '../hebrew';
import type { Translation } from '../translation';

/** Members: who is on a trip, roles, invites and deleting the trip (web page and app screen). */
const en = {
  title: 'Members',
  subtitle: 'Owners manage the trip. Editors add and vote. Viewers can only look.',
  roles: { OWNER: 'Owner', EDITOR: 'Editor', VIEWER: 'Viewer' },
  removed: (name: string) => `${name} was removed from the trip.`,
  people: 'People on this trip',
  youSuffix: ' (you)',
  roleFor: (name: string) => `Role for ${name}`,
  leave: 'Leave',
  remove: 'Remove',
  owes: (amount: string) => `Owes ${amount} · settle first`,
  isOwed: (amount: string) => `Is owed ${amount} · settle first`,
  leaveTitle: 'Leave this trip?',
  removeTitle: (name: string) => `Remove ${name}?`,
  leaveBody:
    'You will lose access until someone invites you again. Your personal expenses on this trip will be deleted.',
  removeBody: (name: string) =>
    `${name} will lose access to this trip, and their personal expenses on it will be deleted. Their balance must be settled first.`,
  leaveTrip: 'Leave trip',
  deleted: (trip: string) => `${trip} was deleted.`,
  deleteHeading: 'Delete this trip',
  deleteBody:
    "Removes the itinerary, ideas, expenses, bookings and uploaded documents for everyone. This can't be undone.",
  deleteTrip: 'Delete trip',
  deleteTitle: (trip: string) => `Delete ${trip}?`,
  deleteConfirmBody:
    'Everything in this trip — plans, ideas and votes, expenses, bookings and their documents — is permanently deleted for every member.',
  invite: 'Invite people',
  inviteBody: 'Anyone with the link can join for 7 days.',
  role: 'Role',
  newLink: 'New link',
  createLink: 'Create invite link',
  inviteLink: 'Invite link',
  copied: 'Copied',
  copyLink: 'Copy link',
  backToSetup: 'Back to setup',
  /** Phone app only (keep the English as the app shows it). */
  app: {
    nowRole: (name: string, role: string) => `${name} is now ${role.toLowerCase()}.`,
    left: (trip: string) => `You left ${trip}.`,
    removeBody: (name: string) =>
      `${name} will lose access to this trip, and their personal expenses on it will be deleted.`,
    leaving: 'Leaving…',
    removing: 'Removing…',
    roleA11y: (name: string, role: string) => `Role for ${name}: ${role}. Change`,
    onTrip: (n: number) => `On this trip · ${n}`,
    shareMessage: (trip: string, link: string) => `Join ${trip} on Nislope: ${link}`,
    shareLabel: 'Share invite link',
    shareLink: 'Share link',
    linkReady: 'Invite link · ready to share',
    leaveA11y: 'Leave this trip',
    removeA11y: (name: string) => `Remove ${name}`,
    createFailed: "Couldn't create the link. Please try again.",
    shareUnavailable: "Sharing isn't available here.",
  },
};

const he: Translation<typeof en> = {
  title: 'משתתפים',
  subtitle: 'בעלים מנהלים את הטיול. עורכים מוסיפים ומצביעים. צופים רק מסתכלים.',
  roles: { OWNER: 'בעלים', EDITOR: 'עורך', VIEWER: 'צופה' },
  removed: (name: string) => `${name} כבר לא בטיול.`,
  people: 'המשתתפים בטיול',
  youSuffix: ' (אני)',
  roleFor: (name: string) => `התפקיד של ${name}`,
  leave: 'עזיבה',
  remove: 'הסרה',
  owes: (amount: string) => `חוב של ${amount} · צריך לסגור קודם`,
  isOwed: (amount: string) => `מגיע ${amount} · צריך לסגור קודם`,
  leaveTitle: 'לעזוב את הטיול?',
  removeTitle: (name: string) => `להסיר את ${name}?`,
  leaveBody: 'הגישה תיחסם עד שמישהו יזמין שוב. ההוצאות האישיות בטיול הזה יימחקו.',
  removeBody: (name: string) =>
    `הגישה של ${name} לטיול תיחסם, וההוצאות האישיות של ${name} בו יימחקו. צריך לסגור קודם את היתרה.`,
  leaveTrip: 'עזיבת הטיול',
  deleted: (trip: string) => `${trip} נמחק.`,
  deleteHeading: 'מחיקת הטיול',
  deleteBody: 'מוחק את המסלול, הרעיונות, ההוצאות, ההזמנות והמסמכים שהועלו, אצל כולם. אי אפשר לבטל.',
  deleteTrip: 'מחיקת הטיול',
  deleteTitle: (trip: string) => `למחוק את ${trip}?`,
  deleteConfirmBody:
    'כל מה שבטיול, תוכניות, רעיונות והצבעות, הוצאות, הזמנות והמסמכים שלהן, נמחק לצמיתות אצל כל המשתתפים.',
  invite: 'הזמנת אנשים',
  inviteBody: 'כל מי שיש לו את הקישור יכול להצטרף במשך 7 ימים.',
  role: 'תפקיד',
  newLink: 'קישור חדש',
  createLink: 'יצירת קישור הזמנה',
  inviteLink: 'קישור הזמנה',
  copied: 'הועתק',
  copyLink: 'העתקת הקישור',
  backToSetup: 'חזרה להגדרה',
  app: {
    nowRole: (name: string, role: string) => `התפקיד של ${name} עכשיו: ${role}.`,
    left: (trip: string) => `עזבת את ${trip}.`,
    removeBody: (name: string) =>
      `הגישה של ${name} לטיול תיחסם, וההוצאות האישיות של ${name} בו יימחקו.`,
    leaving: 'עוזבים…',
    removing: 'מסירים…',
    roleA11y: (name: string, role: string) => `התפקיד של ${name}: ${role}. שינוי`,
    onTrip: (n: number) => `בטיול · ${n}`,
    shareMessage: (trip: string, link: string) =>
      `הצטרפות ${prefixed('ל', trip)} ב-Nislope: ${link}`,
    shareLabel: 'שיתוף קישור ההזמנה',
    shareLink: 'שיתוף הקישור',
    linkReady: 'קישור הזמנה · מוכן לשיתוף',
    leaveA11y: 'עזיבת הטיול',
    removeA11y: (name: string) => `הסרת ${name}`,
    createFailed: 'לא הצלחנו ליצור את הקישור. אפשר לנסות שוב.',
    shareUnavailable: 'אי אפשר לשתף מכאן.',
  },
};

export default { en, he };
