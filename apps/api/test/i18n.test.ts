import { describe, expect, it } from 'vitest';
import type { BookingModel } from '../src/graphql/models.js';
import { computeReminders, DEFAULT_PREFS } from '../src/bookings/reminders.js';
import { translateError } from '../src/i18n/errors.js';
import { accountLocale, localeFromHeader } from '../src/i18n/locale.js';
import { resetLinkEmail } from '../src/mail/passwordEmails.js';
import { arrangeDay, closedReason, planDay, type DayInput } from '../src/planning/plan.js';
import { localToInstant } from '../src/lib/time.js';

const TZ = 'Europe/Lisbon';

describe('the language of a request', () => {
  it('reads Hebrew from Accept-Language and defaults to English', () => {
    expect(localeFromHeader('he')).toBe('he');
    expect(localeFromHeader('he-IL,he;q=0.9')).toBe('he');
    expect(localeFromHeader('en-US')).toBe('en');
    expect(localeFromHeader(undefined)).toBe('en');
    expect(accountLocale('HE', 'en')).toBe('he');
    expect(accountLocale(null, 'he')).toBe('he');
  });
});

describe('error messages in Hebrew', () => {
  it('translates known messages and keeps unknown ones', () => {
    expect(translateError('Email or password is incorrect.', 'he')).toBe(
      'האימייל או הסיסמה לא נכונים.',
    );
    expect(translateError('Email or password is incorrect.', 'en')).toBe(
      'Email or password is incorrect.',
    );
    expect(translateError('Settle up in Lisbon before deleting your account.', 'he')).toBe(
      'צריך לסגור את היתרות ב-Lisbon לפני מחיקת החשבון.',
    );
    expect(translateError('Booking not found', 'he')).toBe('ההזמנה לא נמצאה');
    expect(translateError('Something new', 'he')).toBe('Something new');
  });
});

describe('reminders in Hebrew', () => {
  it('writes titles and bodies in the language asked for', () => {
    const stay = {
      id: 'b',
      type: 'STAY',
      status: 'CONFIRMED',
      title: 'Casa do Largo',
      endsAt: localToInstant('2027-05-16T11:00', TZ),
      timeZone: null,
      segments: [],
    } as unknown as BookingModel;
    const [r] = computeReminders([stay], DEFAULT_PREFS, TZ, 'he');
    expect(r!.title).toBe('צ׳ק-אאוט עד 11:00');
    expect(computeReminders([stay], DEFAULT_PREFS, TZ)[0]!.title).toBe('Check out by 11:00');
  });
});

describe('day-plan notes in Hebrew', () => {
  const day = (over: Partial<DayInput>): DayInput => ({
    weekday: 1,
    pace: 'BALANCED',
    stops: [],
    anchor: null,
    travel: () => null,
    ...over,
  });

  it('explains opening hours, issues and the arrange reason', () => {
    const closedMonday = [2, 3].map((d) => ({
      open: { day: d, hour: 10, minute: 0 },
      close: { day: d, hour: 18, minute: 0 },
    }));
    expect(closedReason(closedMonday, 1, 600, 720, 'he')).toBe('סגור בימי שני');
    const plan = planDay(
      day({
        locale: 'he',
        stops: [
          {
            id: 'a',
            title: 'Museu',
            startTime: '12:00',
            durationMinutes: 60,
            fixed: false,
            point: null,
            kind: 'MUSEUM',
            hours: closedMonday,
          },
        ],
      }),
    );
    expect(plan.issues[0]!.message).toBe('סגור בימי שני (מתוכנן 12:00–13:00)');
    expect(arrangeDay(day({ locale: 'he' })).reason).toBe(
      'אין מה לסדר מחדש: צריך שתי עצירות עם מקום.',
    );
  });
});

describe('emails in Hebrew', () => {
  it('sends the reset link in the account language, right to left', () => {
    const mail = resetLinkEmail('a@example.com', 'https://nislope.app/r/x', 'he');
    expect(mail.subject).toBe('איפוס הסיסמה ל-Nislope');
    expect(mail.html).toContain('dir="rtl"');
    expect(resetLinkEmail('a@example.com', 'x').subject).toBe('Reset your Nislope password');
  });
});
