import type { Translation } from '../translation';

/** The phone app's update dialog and the screen that asks for an update (rules §2). */
const en = {
  available: 'A new version of Nislope is available',
  notNow: 'Not now',
  update: 'Update',
  onPlay: (version: string) => `Version ${version} is on Google Play.`,
  readyOnPlay: "It's ready on Google Play.",
  whatsNew: "What's new",
  andMore: (n: number) => `And ${n} more.`,
  youHave: (version: string) => `You have ${version}.`,
  storeFailed: "Couldn't open Google Play. Open it yourself and search for Nislope.",
  requiredTitle: 'Update Nislope to continue',
  requiredBody: (current: string, minimum: string, play: boolean) =>
    `This version (${current}) no longer works with Nislope. Get version ${minimum} or later${play ? ' from Google Play' : ' from your app store'}. Your trips are all still there.`,
  updateOnPlay: 'Update on Google Play',
  checkAgain: 'Check again',
};

const he: Translation<typeof en> = {
  available: 'יש גרסה חדשה של Nislope',
  notNow: 'לא עכשיו',
  update: 'עדכון',
  onPlay: (version: string) => `גרסה ${version} זמינה ב-Google Play.`,
  readyOnPlay: 'היא כבר זמינה ב-Google Play.',
  whatsNew: 'מה חדש',
  andMore: (n: number) => (n === 1 ? 'ועוד שינוי אחד.' : `ועוד ${n} שינויים.`),
  youHave: (version: string) => `הגרסה שלך: ${version}.`,
  storeFailed: 'לא הצלחנו לפתוח את Google Play. אפשר לפתוח אותו ולחפש את Nislope.',
  requiredTitle: 'צריך לעדכן את Nislope כדי להמשיך',
  requiredBody: (current: string, minimum: string, play: boolean) =>
    `הגרסה הזו (${current}) כבר לא עובדת עם Nislope. צריך גרסה ${minimum} ומעלה${play ? ' מ-Google Play' : ' מחנות האפליקציות'}. כל הטיולים שלך עדיין שם.`,
  updateOnPlay: 'עדכון ב-Google Play',
  checkAgain: 'לבדוק שוב',
};

export default { en, he };
