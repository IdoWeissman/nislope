import { useEffect, useSyncExternalStore } from 'react';
import { DevSettings, I18nManager, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import {
  getLocale,
  isRtl,
  resolveLocale,
  setLocale,
  subscribeLocale,
  type LanguageSetting,
  type Locale,
} from '../../../web/src/lib/i18n/locale';
import { readPref, writePref } from './devicePrefs';

/**
 * The phone side of the app language (rules §1.8). The choice is kept on this phone so the app
 * opens in it before anything loads, and the account's choice wins once signed in. Hebrew also
 * turns the whole layout right to left, which React Native only does on a fresh start: the app
 * restarts itself once when the direction changes.
 */
const KEY = 'nislope.language';
const RELOADED_AT = 'nislope.rtlReloadedAt';

/** The phone's own language, e.g. "he_IL" (Android and iOS) or "he-IL". */
export function deviceTags(): string[] {
  const native = (I18nManager.getConstants?.() as { localeIdentifier?: string } | undefined)
    ?.localeIdentifier;
  const tags = native ? [native] : [];
  try {
    tags.push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    /* no Intl: English */
  }
  if (Platform.OS === 'web' && typeof navigator !== 'undefined')
    tags.unshift(...navigator.languages);
  return tags;
}

const parse = (v: string | null): LanguageSetting => (v === 'EN' || v === 'HE' ? v : null);

async function restart() {
  try {
    await Updates.reloadAsync();
  } catch {
    DevSettings.reload(); // development builds, where expo-updates is off
  }
}

/**
 * Makes the layout direction match the language. Returns true when the app is restarting for
 * it. A restart for the same direction that didn't take (the platform refused) is not retried
 * within a minute, so the app can never loop.
 */
async function matchDirection(locale: Locale): Promise<boolean> {
  const rtl = isRtl(locale);
  if (Platform.OS === 'web') {
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
    return false;
  }
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  const [at, dir] = (await readPref(RELOADED_AT))?.split(':') ?? [];
  const target = rtl ? 'rtl' : 'ltr';
  if (dir === target && Date.now() - Number(at) < 60_000) return false;
  await writePref(RELOADED_AT, `${Date.now()}:${target}`).catch(() => undefined);
  await restart();
  return true;
}

/** At launch, before the first screen: the language kept on this phone, else the phone's own. */
export async function initLanguage(): Promise<boolean> {
  const locale = resolveLocale(parse(await readPref(KEY)), deviceTags());
  setLocale(locale);
  return matchDirection(locale);
}

/**
 * The language for work without a screen (the Google Wallet task, the confirmation buttons' task):
 * the one kept on this phone, else the phone's own, with no restart for the direction.
 */
export async function loadLanguage(): Promise<void> {
  setLocale(resolveLocale(parse(await readPref(KEY).catch(() => null)), deviceTags()));
}

/** Shows the app in a language and keeps it on this phone; restarts when the direction flips. */
export async function applyLanguage(setting: LanguageSetting): Promise<void> {
  await writePref(KEY, setting ?? '').catch(() => undefined);
  const locale = resolveLocale(setting, deviceTags());
  setLocale(locale);
  await matchDirection(locale);
}

/** Follows the signed-in account's choice once it has loaded (an account that never chose keeps this phone's). */
export function useAccountLanguage(language: LanguageSetting | undefined) {
  useEffect(() => {
    if (!language) return;
    void readPref(KEY).then((kept) => {
      if (parse(kept) !== language) void applyLanguage(language);
    });
  }, [language]);
}

/** The language "Same as this phone" follows. */
export const deviceLocale = () => resolveLocale(null, deviceTags());

export const useLocale = () => useSyncExternalStore(subscribeLocale, getLocale, getLocale);

/** The strings in the current language; re-renders when it changes. */
export const useMessages = () => messagesFor(useLocale());

export { getLocale, isRtl };

/** Turns an arrow or chevron around when the layout runs right to left. */
export const mirrored = () => (I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined);
