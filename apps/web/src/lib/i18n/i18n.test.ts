import { afterEach, describe, expect, it } from 'vitest';
import { formatDateRange, formatDayShort, formatMoney, formatRelative } from '../format';
import { localeFromTag, resolveLocale, setLocale } from './locale';
import { messagesFor } from './messages';

afterEach(() => setLocale('en'));

describe('app language', () => {
  it('follows the Settings choice, else the device language', () => {
    expect(resolveLocale('HE', ['en-US'])).toBe('he');
    expect(resolveLocale('EN', ['he-IL'])).toBe('en');
    expect(resolveLocale(null, ['he-IL', 'en'])).toBe('he');
    expect(resolveLocale(null, ['fr-FR'])).toBe('en');
    expect(resolveLocale(null, [])).toBe('en');
    expect(localeFromTag('iw_IL')).toBe('he');
  });

  it('has a non-empty Hebrew string for every English one', () => {
    const walk = (en: unknown, he: unknown, path: string) => {
      if (typeof en === 'function') {
        expect(typeof he, path).toBe('function');
        return;
      }
      if (typeof en === 'string') {
        expect(typeof he === 'string' && he.trim().length > 0, path).toBe(true);
        return;
      }
      for (const key of Object.keys(en as object))
        walk((en as never)[key], (he as never)[key], `${path}.${key}`);
    };
    walk(messagesFor('en'), messagesFor('he'), 'messages');
  });

  it('formats dates and relative times in Hebrew', () => {
    setLocale('he');
    expect(formatDateRange('2027-05-14', '2027-05-19')).toBe('14–19 במאי');
    expect(formatDayShort('2027-05-14')).toBe('ו׳ 14');
    const now = Date.parse('2027-05-14T12:00:00Z');
    expect(formatRelative('2027-05-14T11:55:00Z', now)).toBe('לפני 5 דק׳');
    expect(messagesFor().common.days(2)).toBe('יומיים');
    expect(formatMoney(-1280, 'EUR', true)).toBe('\u2066−1,280.00\u00a0€\u2069');
  });
});
