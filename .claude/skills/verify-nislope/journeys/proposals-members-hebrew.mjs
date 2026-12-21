#!/usr/bin/env node
// Proposals, Members, AI assistants and server messages in Hebrew (?lang=he, nothing saved): the
// proposals list, the members page, the AI assistants page, a day plan's notes from the API, and
// an API error (Delete account refused) all read right to left in Hebrew.
// Usage: node .claude/skills/verify-nislope/journeys/proposals-members-hebrew.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'proposals-members-hebrew', viewport });
const { page } = s;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = trips[0].id;

  await page.goto(`${s.base}/trips/${trip}/proposals?lang=he`);
  await page.getByRole('heading', { name: 'הצעות', exact: true }).first().waitFor();
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error(`page direction is ${dir}`);
  await s.shot('01-proposals-hebrew');

  await page.goto(`${s.base}/trips/${trip}/members?lang=he`);
  await page.getByRole('heading', { name: 'משתתפים', exact: true }).first().waitFor();
  await page.getByText('הזמנת אנשים').first().waitFor();
  await s.shot('02-members-hebrew');

  await page.goto(`${s.base}/settings/ai?lang=he`);
  await page.getByRole('heading', { name: 'חיבור עוזר AI' }).waitFor();
  await s.shot('03-ai-assistants-hebrew');

  // The API writes day-plan notes in the page's language.
  await page.goto(`${s.base}/trips/${trip}/itinerary?lang=he`);
  await page.getByText('יום 1').first().waitFor();
  const check = page.getByRole('button', { name: /^תוכנית היום ל/ }).first();
  if (await check.count()) {
    await check.click();
    const dialog = page.getByRole('dialog', { name: /^תוכנית היום/ });
    await dialog.waitFor();
    await page.waitForTimeout(800);
    const text = await dialog.innerText();
    const english = /\b(Closed|Opens|Closes|Clashes|Too late|No time for lunch|from where you stay)\b/;
    if (english.test(text)) throw new Error(`day plan still has English notes: ${text.match(english)[0]}`);
    await s.shot('04-day-plan-notes-hebrew');
    await page.keyboard.press('Escape');
  } else s.note('day-plan', 'no day check on screen; skipped');

  // An API error in Hebrew: Delete account refuses (the demo account can't be deleted, and the
  // password is wrong anyway), so nothing is deleted.
  await page.goto(`${s.base}/delete-account?lang=he`);
  await page.getByRole('heading', { name: 'מחיקת החשבון' }).waitFor();
  await page.getByLabel('סיסמה').fill('not-the-password');
  await page.getByRole('button', { name: 'מחיקת החשבון שלי' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'מחיקת החשבון' }).click();
  await page
    .getByRole('alert')
    .filter({ hasText: /חשבון ההדגמה|הסיסמה לא נכונה/ })
    .waitFor();
  await s.shot('05-api-error-hebrew');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} proposals-members-hebrew (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
