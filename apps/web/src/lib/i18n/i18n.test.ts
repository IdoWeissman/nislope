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

  it('never shows the old name Nislope', () => {
    const texts = (node: unknown): string[] =>
      typeof node === 'string' || typeof node === 'function'
        ? [String(node)]
        : Object.values(node as object).flatMap(texts);
    for (const locale of ['en', 'he'] as const) {
      const all = texts(messagesFor(locale));
      expect(all.length).toBeGreaterThan(500);
      expect(all.filter((s) => /nislope/i.test(s))).toEqual([]);
    }
    expect(messagesFor('en').common.appName).toBe('Ogdan');
    expect(messagesFor('he').common.appName).toBe('אוגדן');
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

describe('Overview and Expenses in Hebrew', () => {
  it('names categories, budgets and booking waits in Hebrew, and keeps English as it was', async () => {
    const { categoryLabel } = await import('../expenseFilters');
    const { budgetLine, myBudgetLine } = await import('../budget');
    const { inDays, countdown } = await import('../bookings');
    const budget = { remaining: '100.00', perDay: '20.00', leftToday: '5.00' };
    expect(categoryLabel('Settlement')).toBe('Payments');
    expect(budgetLine(budget, 'EUR')?.label).toBe('Left today');
    expect(inDays('2026-12-01', '2026-12-03')).toBe('in 2 days');
    expect(countdown('2026-12-01T10:45:00Z', Date.parse('2026-12-01T10:00:00Z'))).toBe('in 45 min');

    setLocale('he');
    expect(categoryLabel('Food')).toBe('אוכל');
    expect(categoryLabel('Snacks')).toBe('Snacks');
    expect(budgetLine(budget, 'EUR')?.label).toBe('נשאר להיום');
    expect(myBudgetLine(budget, 'EUR')?.value).toMatch(/^נשארו .*5\.00.* להיום$/);
    expect(inDays('2026-12-01', '2026-12-03')).toBe('בעוד יומיים');
    expect(countdown('2026-12-01T10:45:00Z', Date.parse('2026-12-01T10:00:00Z'))).toBe(
      'בעוד 45 דק׳',
    );
  });
});

describe('Bookings and Itinerary in Hebrew', () => {
  it('lists missing details, day plans and travel in Hebrew, and keeps English as it was', async () => {
    const { missingList } = await import('../bookings');
    const { durationText, legText, paceLabel } = await import('../../pages/itinerary/planText');
    expect(missingList(['departure time', 'check-out'])).toBe('departure time and check-out');
    expect(durationText(80)).toBe('1 h 20 min');
    expect(legText({ minutes: 12, mode: 'WALK', estimated: true })).toBe('About 12 min walk');
    expect(paceLabel('RELAXED')).toBe('Relaxed');

    setLocale('he');
    expect(missingList(['departure time', 'check-out', 'title'])).toBe(
      'שעת יציאה, צ׳ק-אאוט וכותרת',
    );
    expect(durationText(80)).toBe('1 שע׳ 20 דק׳');
    expect(legText({ minutes: 12, mode: 'WALK', estimated: false })).toBe('12 דק׳ הליכה');
    expect(paceLabel('RELAXED')).toBe('רגוע');
  });
});

describe('Proposals, Members and the assistant in Hebrew', () => {
  it('names voters, roles and suggestions in Hebrew, joining Latin names with a maqaf', async () => {
    const { describeSuggestion } = await import('../assistant');
    const expense = {
      id: 'c',
      tool: 'add_expense' as const,
      args: { description: 'Taxi', amount: '20', paidBy: 'Ben' },
    };
    expect(messagesFor().members.roles.EDITOR).toBe('Editor');
    expect(describeSuggestion(expense, 'EUR').lines[1]).toBe(
      'Paid by Ben · split equally with everyone',
    );

    setLocale('he');
    const he = messagesFor();
    expect(he.members.roles.EDITOR).toBe('עורך');
    expect(he.members.app.shareMessage('Lisbon', 'x')).toBe('הצטרפות ל-Lisbon באוגדן: x');
    expect(he.members.app.shareMessage('ליסבון', 'x')).toBe('הצטרפות לליסבון באוגדן: x');
    expect(he.common.list(['Ana', 'Ben'])).toBe('Ana ו-Ben');
    expect(describeSuggestion(expense, 'EUR')).toMatchObject({
      title: 'הוספת הוצאה',
      lines: [expect.stringContaining('Taxi'), 'שולם ע״י Ben · חלוקה שווה בין כולם'],
    });
  });
});
