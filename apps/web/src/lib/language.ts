import { useEffect, useSyncExternalStore } from 'react';
import { messagesFor } from './i18n/messages';
import {
  getLocale,
  intlLocale,
  isRtl,
  resolveLocale,
  setLocale,
  subscribeLocale,
  type LanguageSetting,
} from './i18n/locale';

/**
 * The web side of the app language (rules §1.8): the last choice is kept in this browser so the
 * sign-in pages already use it, and the account's choice wins once signed in.
 */
const KEY = 'nislope.language';

function stored(): LanguageSetting {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'EN' || v === 'HE' ? v : null;
  } catch {
    return null;
  }
}

const browserTags = () =>
  typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);

/**
 * Shows the app in a language: sets the strings, `<html lang>` and the reading direction, and
 * keeps the choice in this browser unless `keep` is false.
 */
export function applyLanguage(setting: LanguageSetting, keep = true) {
  try {
    if (keep && setting) localStorage.setItem(KEY, setting);
    else if (keep) localStorage.removeItem(KEY);
  } catch {
    /* private mode: this visit only */
  }
  setLocale(resolveLocale(setting, browserTags()));
  const html = document.documentElement;
  html.lang = intlLocale().slice(0, 2);
  html.dir = isRtl() ? 'rtl' : 'ltr';
}

/**
 * Before the first render: `?lang=he` or `?lang=en` for this page only (links and PR
 * screenshots), else the language this browser used last, else its own.
 */
export function initLanguage() {
  const asked = new URLSearchParams(window.location.search).get('lang');
  if (asked === 'he' || asked === 'en') applyLanguage(asked === 'he' ? 'HE' : 'EN', false);
  else applyLanguage(stored());
}

/**
 * Follows the signed-in account's choice once it has loaded. An account that never chose keeps
 * what this browser shows (which may have been switched on the sign-in page).
 */
export function useAccountLanguage(language: LanguageSetting | undefined) {
  useEffect(() => {
    if (language && language !== stored()) applyLanguage(language);
  }, [language]);
}

export const useLocale = () => useSyncExternalStore(subscribeLocale, getLocale, getLocale);

/** The strings in the current language; re-renders when it changes. */
export const useMessages = () => messagesFor(useLocale());

/** The language this browser asks for, which "Same as this device" follows. */
export const browserLocale = () => resolveLocale(null, browserTags());
